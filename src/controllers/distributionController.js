const asyncHandler = require('../utils/asyncHandler');
const ApiError = require('../utils/ApiError');
const { ApiResponse } = require('../utils/ApiResponse');
const { PartnerDistribution, Partner, CompanyReserve } = require('../models');
const { buildCrud } = require('./crudFactory');
const { nextNumber } = require('../services/sequenceService');
const { postDistribution } = require('../services/postingService');
const accounting = require('../services/accountingService');
const { toDecimal128, toDecimal, round2 } = require('../utils/money');
const { logActivity } = require('../services/auditService');

const base = buildCrud(PartnerDistribution, {
  searchFields: ['distributionNumber', 'notes'],
  filterFields: ['status'],
  module: 'distributions',
});

async function buildPreview(companyId, periodStart, periodEnd, override = {}) {
  const pnl = await accounting.getProfitAndLoss(companyId, { startDate: periodStart, endDate: periodEnd });
  const netProfit = toDecimal(pnl.netProfit);
  const reservePercentage = Number(override.reservePercentage ?? 40);
  const distributablePercentage = Number(override.distributablePercentage ?? 60);

  const reserveAmount = round2(netProfit.times(reservePercentage).dividedBy(100));
  const distributableAmount = round2(netProfit.times(distributablePercentage).dividedBy(100));

  const partners = await Partner.find({ companyId, isActive: true }).sort({ name: 1 });
  const distributions = partners.map((p) => ({
    partnerId: p._id,
    partnerName: p.name,
    percentage: p.profitSharePercentage,
    amount: toDecimal128(round2(netProfit.times(p.profitSharePercentage).dividedBy(100))),
    status: 'draft',
  }));

  const allocated = distributions.reduce((sum, d) => sum.plus(toDecimal(d.amount)), toDecimal(0));

  return {
    netProfit: round2(netProfit),
    reservePercentage,
    reserveAmount,
    distributablePercentage,
    distributableAmount,
    distributions,
    allocated,
    unallocated: round2(distributableAmount.minus(allocated)),
    pnl,
  };
}

const preview = asyncHandler(async (req, res) => {
  const { periodStart, periodEnd, reservePercentage, distributablePercentage } = req.query;
  if (!periodStart || !periodEnd) throw ApiError.badRequest('periodStart and periodEnd are required');
  const data = await buildPreview(req.companyId, periodStart, periodEnd, { reservePercentage, distributablePercentage });
  return ApiResponse.ok(res, data);
});

const create = asyncHandler(async (req, res) => {
  const { periodStart, periodEnd, reservePercentage, distributablePercentage, notes } = req.body;
  if (!periodStart || !periodEnd) throw ApiError.badRequest('periodStart and periodEnd are required');

  const data = await buildPreview(req.companyId, periodStart, periodEnd, { reservePercentage, distributablePercentage });
  if (data.netProfit.lte(0)) throw ApiError.badRequest('Cannot distribute a non-positive net profit');

  const distributionNumber = await nextNumber(req.companyId, 'distribution', 'DST');
  const distribution = await PartnerDistribution.create({
    companyId: req.companyId,
    distributionNumber,
    periodStart,
    periodEnd,
    totalNetProfit: toDecimal128(data.netProfit),
    reservePercentage: data.reservePercentage,
    reserveAmount: toDecimal128(data.reserveAmount),
    distributablePercentage: data.distributablePercentage,
    distributableAmount: toDecimal128(data.distributableAmount),
    distributions: data.distributions,
    status: 'draft',
    notes,
  });

  await logActivity(req, { action: 'create', module: 'distributions', entityType: 'PartnerDistribution', entityId: distribution._id, description: `Created distribution ${distributionNumber}` });
  return ApiResponse.created(res, distribution);
});

const approve = asyncHandler(async (req, res) => {
  const distribution = await PartnerDistribution.findOne({ _id: req.params.id, companyId: req.companyId });
  if (!distribution) throw ApiError.notFound('Distribution not found');
  if (distribution.status !== 'draft') throw ApiError.badRequest('Only draft distributions can be approved');

  await postDistribution(distribution, req.user._id);

  const reserve = await CompanyReserve.findOne({ companyId: req.companyId }).sort({ createdAt: 1 });
  if (reserve) {
    reserve.balance = toDecimal128(toDecimal(reserve.balance).plus(toDecimal(distribution.reserveAmount)));
    await reserve.save();
  }

  await logActivity(req, { action: 'approve', module: 'distributions', entityType: 'PartnerDistribution', entityId: distribution._id, description: `Approved distribution ${distribution.distributionNumber}` });
  return ApiResponse.ok(res, distribution);
});

const markPaid = asyncHandler(async (req, res) => {
  const distribution = await PartnerDistribution.findOne({ _id: req.params.id, companyId: req.companyId });
  if (!distribution) throw ApiError.notFound('Distribution not found');
  if (distribution.status !== 'approved') throw ApiError.badRequest('Distribution must be approved first');
  distribution.status = 'paid';
  distribution.distributions.forEach((d) => {
    d.status = 'paid';
    d.paidAt = new Date();
  });
  await distribution.save();
  return ApiResponse.ok(res, distribution);
});

const remove = asyncHandler(async (req, res) => {
  const distribution = await PartnerDistribution.findOne({ _id: req.params.id, companyId: req.companyId });
  if (!distribution) throw ApiError.notFound('Distribution not found');
  if (distribution.status !== 'draft') throw ApiError.badRequest('Only draft distributions can be deleted');
  await distribution.deleteOne();
  return ApiResponse.ok(res, { id: distribution._id }, null, 'Deleted');
});

module.exports = { ...base, preview, create, approve, markPaid, remove };
