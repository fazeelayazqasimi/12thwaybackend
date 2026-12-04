const asyncHandler = require('../utils/asyncHandler');
const ApiError = require('../utils/ApiError');
const { ApiResponse } = require('../utils/ApiResponse');
const { Investment, Investor } = require('../models');
const { buildCrud } = require('./crudFactory');
const { postInvestment } = require('../services/postingService');
const { toDecimal128, toDecimal } = require('../utils/money');
const { logActivity } = require('../services/auditService');

const base = buildCrud(Investment, {
  searchFields: ['description'],
  filterFields: ['status', 'type', 'investorId', 'partnerId'],
  populate: ['investorId', 'partnerId'],
  module: 'investments',
});

const create = asyncHandler(async (req, res) => {
  const { investorId, partnerId, amount, type, date, description } = req.body;
  const amt = toDecimal(amount);
  if (amt.lte(0)) throw ApiError.badRequest('Investment amount must be greater than zero');

  const investment = await Investment.create({
    companyId: req.companyId,
    investorId,
    partnerId,
    amount: toDecimal128(amt),
    type: type || 'equity',
    date: date || new Date(),
    description,
    status: 'active',
  });

  await postInvestment(investment, req.user._id);

  if (investorId) {
    const investor = await Investor.findOne({ _id: investorId, companyId: req.companyId });
    if (investor) {
      investor.totalInvested = toDecimal128(toDecimal(investor.totalInvested).plus(amt));
      await investor.save();
    }
  }

  await logActivity(req, { action: 'create', module: 'investments', entityType: 'Investment', entityId: investment._id, description: 'Recorded investment' });
  return ApiResponse.created(res, investment);
});

module.exports = { ...base, create };
