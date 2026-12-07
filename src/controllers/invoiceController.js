const asyncHandler = require('../utils/asyncHandler');
const ApiError = require('../utils/ApiError');
const { ApiResponse } = require('../utils/ApiResponse');
const { Invoice, Payment } = require('../models');
const { buildCrud } = require('./crudFactory');
const { nextNumber } = require('../services/sequenceService');
const { computeDocumentTotals, postInvoice } = require('../services/postingService');
const accounting = require('../services/accountingService');
const { toDecimal128, toDecimal } = require('../utils/money');
const { logActivity } = require('../services/auditService');
const { sanitizeCustomFields, getDocConfig } = require('../utils/documentCustomFields');

const base = buildCrud(Invoice, {
  searchFields: ['invoiceNumber', 'notes'],
  filterFields: ['status', 'clientId', 'vendorId', 'projectId'],
  populate: ['clientId', 'vendorId', 'projectId', 'items.headId', 'items.subHeadId'],
  module: 'invoices',
});

const create = asyncHandler(async (req, res) => {
  const { items = [], discount = 0, customFields: rawCustomFields, ...rest } = req.body;
  if (!rest.clientId && !rest.vendorId) throw ApiError.badRequest('Select a client or vendor');
  const totals = computeDocumentTotals(items, discount);
  const invoiceNumber = rest.invoiceNumber || (await nextNumber(req.companyId, 'invoice', 'INV'));
  const custom = sanitizeCustomFields(getDocConfig(req.company, 'invoice'), rawCustomFields, { forForm: true });
  if (custom.errors.length) throw ApiError.badRequest(custom.errors[0]);

  const invoice = await Invoice.create({
    ...rest,
    companyId: req.companyId,
    invoiceNumber,
    items: totals.lines,
    subtotal: toDecimal128(totals.subtotal),
    taxTotal: toDecimal128(totals.taxTotal),
    discount: toDecimal128(totals.discount),
    total: toDecimal128(totals.total),
    amountPaid: toDecimal128(0),
    balance: toDecimal128(totals.total),
    customFields: custom.value,
    status: rest.status && ['draft', 'sent'].includes(rest.status) ? rest.status : 'draft',
    createdBy: req.user._id,
  });

  if (invoice.status === 'sent') {
    await postInvoice(invoice, req.user._id);
  }

  await logActivity(req, { action: 'create', module: 'invoices', entityType: 'Invoice', entityId: invoice._id, description: `Created invoice ${invoice.invoiceNumber}` });
  return ApiResponse.created(res, invoice);
});

const update = asyncHandler(async (req, res) => {
  const invoice = await Invoice.findOne({ _id: req.params.id, companyId: req.companyId });
  if (!invoice) throw ApiError.notFound('Invoice not found');
  if (!['draft', 'sent'].includes(invoice.status)) {
    throw ApiError.badRequest('Only draft or unpaid invoices can be edited');
  }
  if (invoice.journalEntryId) {
    throw ApiError.badRequest('Invoice has been posted to the ledger and can no longer be edited');
  }

  const { items, discount, companyId, customFields: rawCustomFields, ...rest } = req.body;
  if (items) {
    const totals = computeDocumentTotals(items, discount ?? invoice.discount);
    invoice.items = totals.lines;
    invoice.subtotal = toDecimal128(totals.subtotal);
    invoice.taxTotal = toDecimal128(totals.taxTotal);
    invoice.discount = toDecimal128(totals.discount);
    invoice.total = toDecimal128(totals.total);
    invoice.balance = toDecimal128(totals.total.minus(toDecimal(invoice.amountPaid)));
  }
  if (rawCustomFields !== undefined) {
    const custom = sanitizeCustomFields(getDocConfig(req.company, 'invoice'), rawCustomFields, { forForm: true });
    if (custom.errors.length) throw ApiError.badRequest(custom.errors[0]);
    invoice.customFields = custom.value;
    invoice.markModified('customFields');
  }
  const editable = ['clientId', 'vendorId', 'projectId', 'issueDate', 'dueDate', 'notes', 'terms', 'status'];
  for (const f of editable) if (rest[f] !== undefined) invoice[f] = rest[f];
  if ((rest.clientId !== undefined || rest.vendorId !== undefined) && !invoice.clientId && !invoice.vendorId) {
    throw ApiError.badRequest('Select a client or vendor');
  }
  await invoice.save();
  return ApiResponse.ok(res, invoice);
});

const remove = asyncHandler(async (req, res) => {
  const invoice = await Invoice.findOne({ _id: req.params.id, companyId: req.companyId });
  if (!invoice) throw ApiError.notFound('Invoice not found');
  if (invoice.journalEntryId) throw ApiError.badRequest('Cannot delete a posted invoice. Void it instead.');
  await invoice.deleteOne();
  return ApiResponse.ok(res, { id: invoice._id }, null, 'Deleted');
});

const send = asyncHandler(async (req, res) => {
  const invoice = await Invoice.findOne({ _id: req.params.id, companyId: req.companyId });
  if (!invoice) throw ApiError.notFound('Invoice not found');
  if (invoice.status === 'void') throw ApiError.badRequest('Cannot post a void invoice');
  if (invoice.journalEntryId) throw ApiError.badRequest('Invoice already posted to ledger');
  await postInvoice(invoice, req.user._id);
  await logActivity(req, { action: 'post', module: 'invoices', entityType: 'Invoice', entityId: invoice._id, description: `Posted invoice ${invoice.invoiceNumber}` });
  return ApiResponse.ok(res, invoice);
});

const voidInvoice = asyncHandler(async (req, res) => {
  const invoice = await Invoice.findOne({ _id: req.params.id, companyId: req.companyId });
  if (!invoice) throw ApiError.notFound('Invoice not found');
  if (invoice.journalEntryId) {
    await accounting.voidJournalEntry(invoice.journalEntryId, req.companyId, req.user._id);
  }
  invoice.status = 'void';
  invoice.balance = toDecimal128(0);
  await invoice.save();
  return ApiResponse.ok(res, invoice);
});

const advanceStatus = asyncHandler(async (req, res) => {
  const invoice = await Invoice.findOne({ _id: req.params.id, companyId: req.companyId });
  if (!invoice) throw ApiError.notFound('Invoice not found');
  const { status } = req.body;
  if (!['draft', 'sent', 'overdue', 'void'].includes(status)) {
    throw ApiError.badRequest('Invalid status transition');
  }
  invoice.status = status;
  await invoice.save();
  return ApiResponse.ok(res, invoice);
});

const summary = asyncHandler(async (req, res) => {
  const invoices = await Invoice.find({ companyId: req.companyId }).lean({ getters: true });
  let outstanding = toDecimal(0);
  let paid = toDecimal(0);
  let overdue = toDecimal(0);
  const now = new Date();
  for (const inv of invoices) {
    if (inv.status === 'void' || inv.status === 'draft') continue;
    outstanding = outstanding.plus(toDecimal(inv.balance));
    paid = paid.plus(toDecimal(inv.amountPaid));
    if (inv.balance > 0 && inv.dueDate && new Date(inv.dueDate) < now) {
      overdue = overdue.plus(toDecimal(inv.balance));
    }
  }
  const payments = await Payment.countDocuments({ companyId: req.companyId });
  return ApiResponse.ok(res, {
    totalOutstanding: Number(outstanding.toFixed(2)),
    totalPaid: Number(paid.toFixed(2)),
    totalOverdue: Number(overdue.toFixed(2)),
    invoiceCount: invoices.length,
    paymentCount: payments,
  });
});

module.exports = { ...base, create, update, remove, send, voidInvoice, advanceStatus, summary };
