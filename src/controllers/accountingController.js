const asyncHandler = require('../utils/asyncHandler');
const ApiError = require('../utils/ApiError');
const { ApiResponse, sendPaginated } = require('../utils/ApiResponse');
const { JournalEntry, Invoice, Expense, ChartOfAccount } = require('../models');
const accounting = require('../services/accountingService');
const { toDecimal, fromDecimal128 } = require('../utils/money');
const { logActivity } = require('../services/auditService');

const listJournals = asyncHandler(async (req, res) => {
  const { page = 1, limit = 20, status, source, startDate, endDate, q, sort = '-date' } = req.query;
  const filter = { companyId: req.companyId };
  if (status) filter.status = status;
  if (source) filter.source = source;
  if (startDate || endDate) {
    filter.date = {};
    if (startDate) filter.date.$gte = new Date(startDate);
    if (endDate) filter.date.$lte = new Date(endDate);
  }
  if (q) {
    filter.$or = [
      { entryNumber: new RegExp(q, 'i') },
      { description: new RegExp(q, 'i') },
      { reference: new RegExp(q, 'i') },
    ];
  }
  const pageNum = Math.max(1, parseInt(page, 10) || 1);
  const limitNum = Math.min(200, Math.max(1, parseInt(limit, 10) || 20));
  const sortSpec = sort.startsWith('-') ? { [sort.slice(1)]: -1 } : { [sort]: 1 };

  const [items, total] = await Promise.all([
    JournalEntry.find(filter)
      .populate('lines.accountId', 'code name type')
      .sort(sortSpec)
      .skip((pageNum - 1) * limitNum)
      .limit(limitNum)
      .lean({ getters: true }),
    JournalEntry.countDocuments(filter),
  ]);
  return sendPaginated(res, { items, page: pageNum, limit: limitNum, total });
});

const getJournal = asyncHandler(async (req, res) => {
  const entry = await JournalEntry.findOne({ _id: req.params.id, companyId: req.companyId }).populate(
    'lines.accountId',
    'code name type'
  );
  if (!entry) throw ApiError.notFound('Journal entry not found');
  return ApiResponse.ok(res, entry);
});

const createJournal = asyncHandler(async (req, res) => {
  const { date, description, reference, lines, status = 'posted', notes } = req.body;
  if (!Array.isArray(lines)) throw ApiError.badRequest('Journal lines are required');
  const entry = await accounting.createJournalEntry({
    companyId: req.companyId,
    date: date || new Date(),
    description,
    reference,
    source: 'manual',
    lines,
    status: status === 'draft' ? 'draft' : 'posted',
    createdBy: req.user._id,
    postedBy: req.user._id,
    notes,
  });
  await logActivity(req, { action: 'create', module: 'accounting', entityType: 'JournalEntry', entityId: entry._id, description: `Created journal ${entry.entryNumber}` });
  return ApiResponse.created(res, entry);
});

const updateJournal = asyncHandler(async (req, res) => {
  const entry = await JournalEntry.findOne({ _id: req.params.id, companyId: req.companyId });
  if (!entry) throw ApiError.notFound('Journal entry not found');
  if (entry.status !== 'draft') throw ApiError.badRequest('Only draft entries can be edited');

  const { date, description, reference, lines, notes } = req.body;
  const replacement = await accounting.createJournalEntry({
    companyId: req.companyId,
    date: date || entry.date,
    description: description || entry.description,
    reference: reference ?? entry.reference,
    source: entry.source,
    sourceId: entry.sourceId,
    lines,
    status: 'draft',
    createdBy: entry.createdBy,
    notes,
    entryNumber: entry.entryNumber,
  });
  await JournalEntry.deleteOne({ _id: entry._id });
  return ApiResponse.ok(res, replacement);
});

const postJournal = asyncHandler(async (req, res) => {
  const entry = await accounting.postJournalEntry(req.params.id, req.companyId, req.user._id);
  return ApiResponse.ok(res, entry);
});

const voidJournal = asyncHandler(async (req, res) => {
  const result = await accounting.voidJournalEntry(req.params.id, req.companyId, req.user._id);
  return ApiResponse.ok(res, result.reversal);
});

const removeJournal = asyncHandler(async (req, res) => {
  const entry = await JournalEntry.findOne({ _id: req.params.id, companyId: req.companyId });
  if (!entry) throw ApiError.notFound('Journal entry not found');
  if (entry.status !== 'draft') throw ApiError.badRequest('Only draft entries can be deleted');
  await entry.deleteOne();
  return ApiResponse.ok(res, { id: entry._id }, null, 'Deleted');
});

const trialBalance = asyncHandler(async (req, res) => {
  const data = await accounting.getTrialBalance(req.companyId, req.query);
  return ApiResponse.ok(res, data);
});

const profitAndLoss = asyncHandler(async (req, res) => {
  const data = await accounting.getProfitAndLoss(req.companyId, req.query);
  return ApiResponse.ok(res, data);
});

const balanceSheet = asyncHandler(async (req, res) => {
  const data = await accounting.getBalanceSheet(req.companyId, req.query);
  return ApiResponse.ok(res, data);
});

const cashFlow = asyncHandler(async (req, res) => {
  const data = await accounting.getCashFlow(req.companyId, req.query);
  return ApiResponse.ok(res, data);
});

const generalLedger = asyncHandler(async (req, res) => {
  const { accountId } = req.params;
  if (!accountId) throw ApiError.badRequest('accountId is required');
  const data = await accounting.getGeneralLedger(req.companyId, accountId, req.query);
  return ApiResponse.ok(res, data);
});

const accountBalances = asyncHandler(async (req, res) => {
  const data = await accounting.getAccountBalances(req.companyId, req.query);
  return ApiResponse.ok(res, data);
});

const receivables = asyncHandler(async (req, res) => {
  const invoiceDocs = await Invoice.find({
    companyId: req.companyId,
    status: { $in: ['sent', 'partial', 'overdue'] },
  })
    .populate('clientId', 'name companyName')
    .sort({ dueDate: 1 })
    .lean({ getters: true });

  const now = new Date();
  const buckets = { current: 0, days30: 0, days60: 0, days90: 0, over90: 0 };
  let total = 0;
  const rows = invoiceDocs.filter((inv) => (inv.balance || 0) > 0).map((inv) => {
    total += inv.balance || 0;
    const due = inv.dueDate ? new Date(inv.dueDate) : now;
    const diff = Math.max(0, Math.floor((now - due) / (1000 * 60 * 60 * 24)));
    if (diff === 0) buckets.current += inv.balance;
    else if (diff <= 30) buckets.days30 += inv.balance;
    else if (diff <= 60) buckets.days60 += inv.balance;
    else if (diff <= 90) buckets.days90 += inv.balance;
    else buckets.over90 += inv.balance;
    return {
      _id: inv._id,
      invoiceNumber: inv.invoiceNumber,
      client: inv.clientId,
      issueDate: inv.issueDate,
      dueDate: inv.dueDate,
      total: inv.total,
      amountPaid: inv.amountPaid,
      balance: inv.balance,
      daysOverdue: diff,
    };
  });
  return ApiResponse.ok(res, { rows, total: Number(total.toFixed(2)), buckets });
});

const payables = asyncHandler(async (req, res) => {
  const expenses = await Expense.find({
    companyId: req.companyId,
    isPayable: true,
    status: { $in: ['approved'] },
  })
    .populate('vendorId', 'name')
    .sort({ date: 1 })
    .lean({ getters: true });

  const rows = expenses.map((exp) => ({
    _id: exp._id,
    expenseNumber: exp.expenseNumber,
    vendor: exp.vendorId,
    date: exp.date,
    total: exp.total,
    status: exp.status,
  }));
  const total = expenses.reduce((sum, e) => sum + (e.total || 0), 0);
  return ApiResponse.ok(res, { rows, total: Number(total.toFixed(2)) });
});

const chartReferences = asyncHandler(async (req, res) => {
  const accounts = await ChartOfAccount.find({ companyId: req.companyId, isActive: true })
    .select('code name type')
    .sort({ code: 1 })
    .lean();
  return ApiResponse.ok(res, accounts);
});

module.exports = {
  listJournals,
  getJournal,
  createJournal,
  updateJournal,
  postJournal,
  voidJournal,
  removeJournal,
  trialBalance,
  profitAndLoss,
  balanceSheet,
  cashFlow,
  generalLedger,
  accountBalances,
  receivables,
  payables,
  chartReferences,
  fromDecimal128,
};
