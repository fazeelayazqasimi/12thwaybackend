const asyncHandler = require('../utils/asyncHandler');
const ApiError = require('../utils/ApiError');
const { ApiResponse } = require('../utils/ApiResponse');
const { Lead, Client } = require('../models');
const { buildCrud } = require('./crudFactory');
const { logActivity } = require('../services/auditService');

const base = buildCrud(Lead, {
  searchFields: ['name', 'companyName', 'email', 'phone'],
  filterFields: ['status', 'source', 'assignedTo'],
  populate: ['assignedTo', 'convertedClientId'],
  module: 'leads',
});

const convert = asyncHandler(async (req, res) => {
  const lead = await Lead.findOne({ _id: req.params.id, companyId: req.companyId });
  if (!lead) throw ApiError.notFound('Lead not found');
  if (lead.convertedClientId) throw ApiError.badRequest('Lead already converted');

  const client = await Client.create({
    companyId: req.companyId,
    name: lead.name,
    companyName: lead.companyName,
    email: lead.email,
    phone: lead.phone,
    status: 'active',
    notes: lead.notes,
  });

  lead.status = 'won';
  lead.convertedClientId = client._id;
  await lead.save();

  await logActivity(req, { action: 'convert', module: 'leads', entityType: 'Lead', entityId: lead._id, description: `Converted lead ${lead.name} to client` });
  return ApiResponse.created(res, client);
});

module.exports = { ...base, convert };
