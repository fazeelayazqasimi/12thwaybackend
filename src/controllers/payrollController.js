const asyncHandler = require('../utils/asyncHandler');
const ApiError = require('../utils/ApiError');
const { ApiResponse } = require('../utils/ApiResponse');
const { Payroll, Employee } = require('../models');
const { buildCrud } = require('./crudFactory');
const { nextNumber } = require('../services/sequenceService');
const { postPayroll, payPayroll } = require('../services/postingService');
const { toDecimal128, toDecimal } = require('../utils/money');
const { logActivity } = require('../services/auditService');

const base = buildCrud(Payroll, {
  searchFields: ['payrollNumber'],
  filterFields: ['status', 'year', 'month'],
  module: 'payroll',
});

const generate = asyncHandler(async (req, res) => {
  const month = Number(req.body.month);
  const year = Number(req.body.year);
  if (!month || month < 1 || month > 12) throw ApiError.badRequest('Valid month is required');
  if (!year) throw ApiError.badRequest('Valid year is required');

  const existing = await Payroll.findOne({ companyId: req.companyId, month, year });
  if (existing) throw ApiError.conflict(`Payroll for ${month}/${year} already exists`);

  const employees = await Employee.find({ companyId: req.companyId, status: 'active' });
  if (!employees.length) throw ApiError.badRequest('No active employees to process');

  let totalGross = toDecimal(0);
  let totalDeductions = toDecimal(0);
  let totalNet = toDecimal(0);

  const items = employees.map((emp) => {
    const baseSalary = toDecimal(emp.salary);
    const allowances = toDecimal(0);
    const deductions = toDecimal(0);
    const tax = toDecimal(req.body.taxRate || 0).times(baseSalary).dividedBy(100);
    const gross = baseSalary.plus(allowances);
    const net = gross.minus(deductions).minus(tax);
    totalGross = totalGross.plus(gross);
    totalDeductions = totalDeductions.plus(deductions).plus(tax);
    totalNet = totalNet.plus(net);
    return {
      employeeId: emp._id,
      employeeName: `${emp.firstName} ${emp.lastName}`.trim(),
      baseSalary: toDecimal128(baseSalary),
      allowances: toDecimal128(allowances),
      deductions: toDecimal128(deductions),
      tax: toDecimal128(tax),
      netPay: toDecimal128(net),
    };
  });

  const payrollNumber = await nextNumber(req.companyId, 'payroll', 'PR');
  const periodStart = new Date(year, month - 1, 1);
  const periodEnd = new Date(year, month, 0, 23, 59, 59);

  const payroll = await Payroll.create({
    companyId: req.companyId,
    payrollNumber,
    month,
    year,
    periodStart,
    periodEnd,
    items,
    totalGross: toDecimal128(totalGross),
    totalDeductions: toDecimal128(totalDeductions),
    totalNet: toDecimal128(totalNet),
    status: 'draft',
    processedBy: req.user._id,
  });

  await logActivity(req, { action: 'generate', module: 'payroll', entityType: 'Payroll', entityId: payroll._id, description: `Generated payroll ${payrollNumber}` });
  return ApiResponse.created(res, payroll);
});

const approve = asyncHandler(async (req, res) => {
  const payroll = await Payroll.findOne({ _id: req.params.id, companyId: req.companyId });
  if (!payroll) throw ApiError.notFound('Payroll not found');
  if (payroll.status !== 'draft') throw ApiError.badRequest('Only draft payrolls can be approved');
  await postPayroll(payroll, req.user._id);
  return ApiResponse.ok(res, payroll);
});

const pay = asyncHandler(async (req, res) => {
  const payroll = await Payroll.findOne({ _id: req.params.id, companyId: req.companyId });
  if (!payroll) throw ApiError.notFound('Payroll not found');
  if (payroll.status !== 'approved') throw ApiError.badRequest('Payroll must be approved before payment');
  const result = await payPayroll(payroll, req.user._id);
  return ApiResponse.ok(res, result.payroll);
});

const remove = asyncHandler(async (req, res) => {
  const payroll = await Payroll.findOne({ _id: req.params.id, companyId: req.companyId });
  if (!payroll) throw ApiError.notFound('Payroll not found');
  if (payroll.status !== 'draft') throw ApiError.badRequest('Only draft payroll can be deleted');
  await payroll.deleteOne();
  return ApiResponse.ok(res, { id: payroll._id }, null, 'Deleted');
});

const bulkRemove = asyncHandler(async (req, res) => {
  const ids = Array.isArray(req.body?.ids) ? req.body.ids.filter(Boolean) : [];
  if (!ids.length) throw ApiError.badRequest('ids are required');
  const result = await Payroll.deleteMany({ _id: { $in: ids }, companyId: req.companyId, status: 'draft' });
  return ApiResponse.ok(res, { deleted: result.deletedCount || 0 });
});

const summary = asyncHandler(async (req, res) => {
  const payrolls = await Payroll.find({ companyId: req.companyId }).lean({ getters: true });
  let totalNet = 0;
  let totalGross = 0;
  for (const p of payrolls) {
    totalNet += p.totalNet || 0;
    totalGross += p.totalGross || 0;
  }
  return ApiResponse.ok(res, {
    count: payrolls.length,
    totalNet,
    totalGross,
    latest: payrolls.sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt))[0] || null,
  });
});

module.exports = { ...base, generate, approve, pay, remove, bulkRemove, summary };
