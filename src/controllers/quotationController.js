const asyncHandler = require('../utils/asyncHandler');
const ApiError = require('../utils/ApiError');
const { ApiResponse } = require('../utils/ApiResponse');
const { Quotation, Invoice } = require('../models');
const { buildCrud } = require('./crudFactory');
const { nextNumber } = require('../services/sequenceService');
const { computeDocumentTotals } = require('../services/postingService');
const { toDecimal128 } = require('../utils/money');
const { logActivity } = require('../services/auditService');

const base = buildCrud(Quotation, {
  searchFields: ['quotationNumber', 'notes'],
  filterFields: ['status', 'clientId', 'leadId'],
  populate: ['clientId', 'leadId', 'headId', 'items.inventoryId', 'items.typeId'],
  module: 'quotations',
});

const create = asyncHandler(async (req, res) => {
  const { items = [], discount = 0, ...rest } = req.body;
  const totals = computeDocumentTotals(items, discount);
  const quotationNumber = rest.quotationNumber || (await nextNumber(req.companyId, 'quotation', 'QTN'));

  const quotation = await Quotation.create({
    ...rest,
    companyId: req.companyId,
    quotationNumber,
    items: totals.lines,
    subtotal: toDecimal128(totals.subtotal),
    taxTotal: toDecimal128(totals.taxTotal),
    discount: toDecimal128(totals.discount),
    total: toDecimal128(totals.total),
    createdBy: req.user._id,
  });

  await logActivity(req, { action: 'create', module: 'quotations', entityType: 'Quotation', entityId: quotation._id, description: `Created quotation ${quotation.quotationNumber}` });
  return ApiResponse.created(res, quotation);
});

const update = asyncHandler(async (req, res) => {
  const quotation = await Quotation.findOne({ _id: req.params.id, companyId: req.companyId });
  if (!quotation) throw ApiError.notFound('Quotation not found');
  if (['converted', 'accepted'].includes(quotation.status)) {
    throw ApiError.badRequest('Converted quotations cannot be edited');
  }
  const { items, discount, companyId, ...rest } = req.body;
  if (items) {
    const totals = computeDocumentTotals(items, discount ?? quotation.discount);
    quotation.items = totals.lines;
    quotation.subtotal = toDecimal128(totals.subtotal);
    quotation.taxTotal = toDecimal128(totals.taxTotal);
    quotation.discount = toDecimal128(totals.discount);
    quotation.total = toDecimal128(totals.total);
  }
  const editable = ['clientId', 'leadId', 'headId', 'issueDate', 'validUntil', 'status', 'notes', 'terms'];
  for (const f of editable) if (rest[f] !== undefined) quotation[f] = rest[f];
  await quotation.save();
  return ApiResponse.ok(res, quotation);
});

const convert = asyncHandler(async (req, res) => {
  const quotation = await Quotation.findOne({ _id: req.params.id, companyId: req.companyId });
  if (!quotation) throw ApiError.notFound('Quotation not found');
  if (quotation.convertedInvoiceId) throw ApiError.badRequest('Quotation already converted');
  if (!quotation.clientId) throw ApiError.badRequest('Quotation must reference a client before conversion');

  const invoiceNumber = await nextNumber(req.companyId, 'invoice', 'INV');
  const invoice = await Invoice.create({
    companyId: req.companyId,
    invoiceNumber,
    clientId: quotation.clientId,
    headId: quotation.headId,
    quotationId: quotation._id,
    issueDate: new Date(),
    dueDate: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000),
    items: quotation.items,
    subtotal: quotation.subtotal,
    taxTotal: quotation.taxTotal,
    discount: quotation.discount,
    total: quotation.total,
    amountPaid: toDecimal128(0),
    balance: quotation.total,
    status: 'draft',
    notes: quotation.notes,
    terms: quotation.terms,
    createdBy: req.user._id,
  });

  quotation.status = 'converted';
  quotation.convertedInvoiceId = invoice._id;
  await quotation.save();

  await logActivity(req, { action: 'convert', module: 'quotations', entityType: 'Quotation', entityId: quotation._id, description: `Converted quotation to invoice ${invoice.invoiceNumber}` });
  return ApiResponse.created(res, invoice);
});

module.exports = { ...base, create, update, convert };
