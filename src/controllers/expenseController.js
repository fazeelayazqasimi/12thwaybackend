const asyncHandler = require('../utils/asyncHandler');
const ApiError = require('../utils/ApiError');
const { ApiResponse } = require('../utils/ApiResponse');
const { Expense } = require('../models');
const { buildCrud } = require('./crudFactory');
const { nextNumber } = require('../services/sequenceService');
const { postExpense } = require('../services/postingService');
const accounting = require('../services/accountingService');
const { resolveCashAccount } = require('../services/postingService');
const { toDecimal128, toDecimal } = require('../utils/money');
const { logActivity } = require('../services/auditService');

const base = buildCrud(Expense, {
  searchFields: ['expenseNumber', 'description', 'category'],
  filterFields: ['status', 'vendorId', 'category', 'headId', 'subHeadId', 'isPayable'],
  populate: ['vendorId', 'headId', 'subHeadId', 'expenseAccountId', 'paymentAccountId'],
  module: 'expenses',
});

const create = asyncHandler(async (req, res) => {
  const { amount = 0, taxAmount = 0, ...rest } = req.body;
  const amt = toDecimal(amount);
  const tax = toDecimal(taxAmount);
  const total = amt.plus(tax);
  if (total.lte(0)) throw ApiError.badRequest('Expense total must be greater than zero');

  const expenseNumber = rest.expenseNumber || (await nextNumber(req.companyId, 'expense', 'EXP'));

  const expense = await Expense.create({
    ...rest,
    companyId: req.companyId,
    expenseNumber,
    amount: toDecimal128(amt),
    taxAmount: toDecimal128(tax),
    total: toDecimal128(total),
    status: 'pending',
    createdBy: req.user._id,
  });

  await logActivity(req, { action: 'create', module: 'expenses', entityType: 'Expense', entityId: expense._id, description: `Created expense ${expense.expenseNumber}` });
  return ApiResponse.created(res, expense);
});

const update = asyncHandler(async (req, res) => {
  const expense = await Expense.findOne({ _id: req.params.id, companyId: req.companyId });
  if (!expense) throw ApiError.notFound('Expense not found');
  if (expense.journalEntryId) throw ApiError.badRequest('Posted expenses cannot be edited');

  const { amount, taxAmount, companyId, ...rest } = req.body;
  if (amount !== undefined || taxAmount !== undefined) {
    const amt = toDecimal(amount ?? expense.amount);
    const tax = toDecimal(taxAmount ?? expense.taxAmount);
    expense.amount = toDecimal128(amt);
    expense.taxAmount = toDecimal128(tax);
    expense.total = toDecimal128(amt.plus(tax));
  }
  const editable = ['vendorId', 'category', 'headId', 'subHeadId', 'description', 'expenseAccountId', 'paymentAccountId', 'paymentMethod', 'date', 'isPayable', 'notes'];
  for (const f of editable) if (rest[f] !== undefined) expense[f] = rest[f];
  await expense.save();
  return ApiResponse.ok(res, expense);
});

const approve = asyncHandler(async (req, res) => {
  const expense = await Expense.findOne({ _id: req.params.id, companyId: req.companyId });
  if (!expense) throw ApiError.notFound('Expense not found');
  if (expense.journalEntryId) throw ApiError.badRequest('Expense already posted');
  await postExpense(expense, req.user._id, { payNow: false });
  await logActivity(req, { action: 'approve', module: 'expenses', entityType: 'Expense', entityId: expense._id, description: `Approved expense ${expense.expenseNumber}` });
  return ApiResponse.ok(res, expense);
});

const pay = asyncHandler(async (req, res) => {
  const expense = await Expense.findOne({ _id: req.params.id, companyId: req.companyId });
  if (!expense) throw ApiError.notFound('Expense not found');
  if (expense.status === 'paid') throw ApiError.badRequest('Expense already paid');
  if (!expense.journalEntryId) {
    await postExpense(expense, req.user._id, { payNow: true });
    return ApiResponse.ok(res, expense);
  }
  const amt = toDecimal(expense.total);
  const ap = await accounting.getDefaultAccount(req.companyId, '2000');
  const cash = await resolveCashAccount(req.companyId, expense.paymentMethod, expense.paymentAccountId);
  await accounting.createJournalEntry({
    companyId: req.companyId,
    date: new Date(),
    description: `Expense payment ${expense.expenseNumber}`,
    reference: expense.expenseNumber,
    source: 'expense',
    sourceId: expense._id,
    lines: [
      { accountId: ap._id, description: 'Payable cleared', debit: amt, credit: 0 },
      { accountId: cash, description: 'Expense payment', debit: 0, credit: amt },
    ],
    createdBy: req.user._id,
    postedBy: req.user._id,
  });
  expense.status = 'paid';
  expense.paidAt = new Date();
  await expense.save();
  return ApiResponse.ok(res, expense);
});

const reject = asyncHandler(async (req, res) => {
  const expense = await Expense.findOne({ _id: req.params.id, companyId: req.companyId });
  if (!expense) throw ApiError.notFound('Expense not found');
  if (expense.journalEntryId) throw ApiError.badRequest('Posted expenses cannot be rejected');
  expense.status = 'rejected';
  await expense.save();
  return ApiResponse.ok(res, expense);
});

const remove = asyncHandler(async (req, res) => {
  const expense = await Expense.findOne({ _id: req.params.id, companyId: req.companyId });
  if (!expense) throw ApiError.notFound('Expense not found');
  if (expense.journalEntryId) throw ApiError.badRequest('Posted expenses cannot be deleted');
  await expense.deleteOne();
  return ApiResponse.ok(res, { id: expense._id }, null, 'Deleted');
});

module.exports = { ...base, create, update, approve, pay, reject, remove };
