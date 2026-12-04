const asyncHandler = require('../utils/asyncHandler');
const { ApiResponse } = require('../utils/ApiResponse');
const { Project, Task, Client, Invoice, JournalEntry, Lead, Employee, Vendor } = require('../models');
const accounting = require('../services/accountingService');
const { toDecimal, round2 } = require('../utils/money');

function monthRange(date) {
  const start = new Date(date.getFullYear(), date.getMonth(), 1);
  const end = new Date(date.getFullYear(), date.getMonth() + 1, 0, 23, 59, 59, 999);
  return { start, end };
}

const stats = asyncHandler(async (req, res) => {
  const now = new Date();
  const startDate = req.query.startDate ? new Date(req.query.startDate) : new Date(now.getFullYear(), 0, 1);
  const endDate = req.query.endDate ? new Date(req.query.endDate) : now;

  const pnl = await accounting.getProfitAndLoss(req.companyId, { startDate, endDate });
  const balances = await accounting.getAccountBalances(req.companyId);

  const cashCodes = ['1000', '1010'];
  let cashBalance = toDecimal(0);
  for (const b of balances) {
    if (cashCodes.includes(b.code)) cashBalance = cashBalance.plus(toDecimal(b.balance));
  }

  const ar = balances.find((b) => b.code === '1100');
  const ap = balances.find((b) => b.code === '2000');

  const [clientCount, projectCount, openInvoices, pendingTasks, leadCount, employeeCount, vendorCount] =
    await Promise.all([
      Client.countDocuments({ companyId: req.companyId, status: 'active' }),
      Project.countDocuments({ companyId: req.companyId }),
      Invoice.countDocuments({ companyId: req.companyId, status: { $in: ['sent', 'partial', 'overdue'] } }),
      Task.countDocuments({ companyId: req.companyId, status: { $in: ['todo', 'in_progress', 'review'] } }),
      Lead.countDocuments({ companyId: req.companyId, status: { $nin: ['won', 'lost'] } }),
      Employee.countDocuments({ companyId: req.companyId, status: 'active' }),
      Vendor.countDocuments({ companyId: req.companyId, status: 'active' }),
    ]);

  const months = [];
  for (let i = 5; i >= 0; i -= 1) {
    const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
    const { start, end } = monthRange(d);
    // eslint-disable-next-line no-await-in-loop
    const monthPnl = await accounting.getProfitAndLoss(req.companyId, { startDate: start, endDate: end });
    months.push({
      month: d.toLocaleString('en-US', { month: 'short' }),
      year: d.getFullYear(),
      revenue: Number(monthPnl.totalRevenue),
      expenses: Number(monthPnl.totalExpenses),
      profit: Number(monthPnl.netProfit),
    });
  }

  const projectStatusAgg = await Project.aggregate([
    { $match: { companyId: req.company._id } },
    { $group: { _id: '$status', count: { $sum: 1 } } },
  ]);

  const recentEntries = await JournalEntry.find({ companyId: req.companyId, status: 'posted' })
    .sort({ date: -1, createdAt: -1 })
    .limit(8)
    .lean();

  const recentProjects = await Project.find({ companyId: req.companyId })
    .populate('clientId', 'name companyName')
    .populate('managerId', 'name')
    .sort({ createdAt: -1 })
    .limit(5)
    .lean();

  const upcomingTasks = await Task.find({
    companyId: req.companyId,
    status: { $in: ['todo', 'in_progress', 'review'] },
  })
    .populate('assignedTo', 'name')
    .sort({ dueDate: 1 })
    .limit(6)
    .lean();

  return ApiResponse.ok(res, {
    period: { startDate, endDate },
    kpis: {
      totalRevenue: Number(pnl.totalRevenue),
      totalExpenses: Number(pnl.totalExpenses),
      netProfit: Number(pnl.netProfit),
      cashBalance: Number(round2(cashBalance)),
      accountsReceivable: ar ? Number(ar.balance) : 0,
      accountsPayable: ap ? Number(ap.balance) : 0,
    },
    counts: { clientCount, projectCount, openInvoices, pendingTasks, leadCount, employeeCount, vendorCount },
    charts: {
      monthly: months,
      projectStatus: projectStatusAgg.map((p) => ({ status: p._id, count: p.count })),
    },
    recentTransactions: recentEntries.map((e) => ({
      _id: e._id,
      entryNumber: e.entryNumber,
      description: e.description,
      category: e.source,
      date: e.date,
      amount: e.totalDebit,
      status: e.status,
    })),
    recentProjects,
    upcomingTasks,
  });
});

module.exports = { stats };
