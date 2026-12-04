const asyncHandler = require('../utils/asyncHandler');
const ApiError = require('../utils/ApiError');
const { ApiResponse } = require('../utils/ApiResponse');
const { CapitalContribution, Partner } = require('../models');
const { buildCrud } = require('./crudFactory');
const { postCapitalContribution } = require('../services/postingService');
const { toDecimal128, toDecimal } = require('../utils/money');
const { logActivity } = require('../services/auditService');

const base = buildCrud(CapitalContribution, {
  searchFields: ['reference', 'notes'],
  filterFields: ['partnerId', 'method'],
  populate: ['partnerId'],
  module: 'capital',
});

const create = asyncHandler(async (req, res) => {
  const { partnerId, amount, method, date, reference, notes } = req.body;
  if (!partnerId) throw ApiError.badRequest('Partner is required');
  const amt = toDecimal(amount);
  if (amt.lte(0)) throw ApiError.badRequest('Amount must be greater than zero');

  const partner = await Partner.findOne({ _id: partnerId, companyId: req.companyId });
  if (!partner) throw ApiError.notFound('Partner not found');

  const contribution = await CapitalContribution.create({
    companyId: req.companyId,
    partnerId,
    amount: toDecimal128(amt),
    method: method || 'bank_transfer',
    date: date || new Date(),
    reference,
    notes,
    createdBy: req.user._id,
  });

  await postCapitalContribution(contribution, req.user._id);

  partner.capitalContributed = toDecimal128(toDecimal(partner.capitalContributed).plus(amt));
  await partner.save();

  await logActivity(req, { action: 'create', module: 'capital', entityType: 'CapitalContribution', entityId: contribution._id, description: `Capital contribution by ${partner.name}` });
  return ApiResponse.created(res, contribution);
});

const remove = asyncHandler(async (req, res) => {
  const contribution = await CapitalContribution.findOne({ _id: req.params.id, companyId: req.companyId });
  if (!contribution) throw ApiError.notFound('Contribution not found');
  if (contribution.journalEntryId) throw ApiError.badRequest('Posted contributions cannot be deleted');
  await contribution.deleteOne();
  return ApiResponse.ok(res, { id: contribution._id }, null, 'Deleted');
});

module.exports = { ...base, create, remove };
