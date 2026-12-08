const asyncHandler = require('../utils/asyncHandler');
const ApiError = require('../utils/ApiError');
const { ApiResponse } = require('../utils/ApiResponse');
const { PurchaseOrder, Vendor, Inventory } = require('../models');
const { buildCrud } = require('./crudFactory');
const { nextNumber } = require('../services/sequenceService');
const { computeDocumentTotals, postPurchaseOrder } = require('../services/postingService');
const accounting = require('../services/accountingService');
const { toDecimal128, toDecimal } = require('../utils/money');
const { logActivity } = require('../services/auditService');
const { sanitizeCustomFields, getDocConfig } = require('../utils/documentCustomFields');

const base = buildCrud(PurchaseOrder, {
  searchFields: ['purchaseNumber', 'notes'],
  filterFields: ['status', 'vendorId'],
  populate: ['vendorId', 'headId', 'items.inventoryId', 'items.typeId'],
  module: 'purchases',
  resourceName: 'PurchaseOrder',
});

function normalizeItems(items = []) {
  return items.map((item) => ({
    inventoryId: item.inventoryId || undefined,
    typeId: item.typeId || undefined,
    headId: item.headId || undefined,
    description: item.description,
    quantity: Number(item.quantity || 0),
    unitCost: Number(item.unitCost ?? item.rate ?? 0),
    taxRate: Number(item.taxRate || 0),
  }));
}

function applyTotals(items, discount) {
  const totals = computeDocumentTotals(
    items.map((item) => ({
      description: item.description,
      quantity: item.quantity,
      rate: item.unitCost,
      taxRate: item.taxRate,
    })),
    discount
  );
  const lines = totals.lines.map((line, idx) => ({
    inventoryId: items[idx].inventoryId,
    typeId: items[idx].typeId,
    headId: items[idx].headId,
    description: line.description,
    quantity: line.quantity,
    unitCost: line.rate,
    taxRate: line.taxRate,
    amount: line.amount,
  }));
  return { totals, lines };
}

const create = asyncHandler(async (req, res) => {
  const { items = [], discount = 0, customFields: rawCustomFields, ...rest } = req.body;
  if (!items.length) throw ApiError.badRequest('At least one line item is required');

  const normalized = normalizeItems(items);
  const { totals, lines } = applyTotals(normalized, discount);
  const purchaseNumber = rest.purchaseNumber || (await nextNumber(req.companyId, 'purchase', 'PO'));
  const custom = sanitizeCustomFields(getDocConfig(req.company, 'purchaseOrder'), rawCustomFields, { forForm: true });
  if (custom.errors.length) throw ApiError.badRequest(custom.errors[0]);

  const purchaseOrder = await PurchaseOrder.create({
    ...rest,
    companyId: req.companyId,
    purchaseNumber,
    items: lines,
    subtotal: toDecimal128(totals.subtotal),
    taxTotal: toDecimal128(totals.taxTotal),
    discount: toDecimal128(totals.discount),
    total: toDecimal128(totals.total),
    customFields: custom.value,
    status: rest.status && ['draft', 'ordered'].includes(rest.status) ? rest.status : 'draft',
    createdBy: req.user._id,
  });

  await postPurchaseOrder(purchaseOrder, req.user._id);

  await logActivity(req, {
    action: 'create',
    module: 'purchases',
    entityType: 'PurchaseOrder',
    entityId: purchaseOrder._id,
    description: `Created purchase order ${purchaseOrder.purchaseNumber}`,
  });
  return ApiResponse.created(res, purchaseOrder);
});

const update = asyncHandler(async (req, res) => {
  const purchaseOrder = await PurchaseOrder.findOne({ _id: req.params.id, companyId: req.companyId });
  if (!purchaseOrder) throw ApiError.notFound('Purchase order not found');
  if (!['draft', 'ordered'].includes(purchaseOrder.status)) {
    throw ApiError.badRequest('Only draft or ordered purchase orders can be edited');
  }

  if (purchaseOrder.journalEntryId) {
    await accounting.voidJournalEntry(purchaseOrder.journalEntryId, req.companyId, req.user._id);
    purchaseOrder.journalEntryId = undefined;
  }

  const { items, discount, companyId, customFields: rawCustomFields, ...rest } = req.body;
  if (items) {
    const normalized = normalizeItems(items);
    const { totals, lines } = applyTotals(normalized, discount ?? purchaseOrder.discount);
    purchaseOrder.items = lines;
    purchaseOrder.subtotal = toDecimal128(totals.subtotal);
    purchaseOrder.taxTotal = toDecimal128(totals.taxTotal);
    purchaseOrder.discount = toDecimal128(totals.discount);
    purchaseOrder.total = toDecimal128(totals.total);
  }
  if (rawCustomFields !== undefined) {
    const custom = sanitizeCustomFields(getDocConfig(req.company, 'purchaseOrder'), rawCustomFields, { forForm: true });
    if (custom.errors.length) throw ApiError.badRequest(custom.errors[0]);
    purchaseOrder.customFields = custom.value;
    purchaseOrder.markModified('customFields');
  }

  const editable = ['vendorId', 'headId', 'orderDate', 'expectedDate', 'notes'];
  for (const field of editable) if (rest[field] !== undefined) purchaseOrder[field] = rest[field];
  if (rest.status && ['draft', 'ordered'].includes(rest.status)) purchaseOrder.status = rest.status;

  await purchaseOrder.save();
  if (toDecimal(purchaseOrder.total).gt(0)) await postPurchaseOrder(purchaseOrder, req.user._id);
  return ApiResponse.ok(res, purchaseOrder);
});

const receive = asyncHandler(async (req, res) => {
  const purchaseOrder = await PurchaseOrder.findOne({ _id: req.params.id, companyId: req.companyId });
  if (!purchaseOrder) throw ApiError.notFound('Purchase order not found');
  if (purchaseOrder.status === 'received') throw ApiError.badRequest('Purchase order has already been received');
  if (purchaseOrder.status === 'cancelled') throw ApiError.badRequest('Cannot receive a cancelled purchase order');
  if (!purchaseOrder.items.length) throw ApiError.badRequest('Purchase order has no line items');

  const stockLines = purchaseOrder.items.filter((item) => item.inventoryId);
  for (const item of stockLines) {
    await Inventory.updateOne(
      { _id: item.inventoryId, companyId: req.companyId },
      { $inc: { quantity: Number(item.quantity || 0) } }
    );
  }

  if (purchaseOrder.vendorId) {
    await Vendor.updateOne(
      { _id: purchaseOrder.vendorId, companyId: req.companyId },
      { $inc: { payableBalance: toDecimal128(purchaseOrder.total) } }
    );
  }

  try {
    if (!purchaseOrder.journalEntryId) await postPurchaseOrder(purchaseOrder, req.user._id);
  } catch (err) {
    for (const item of stockLines) {
      await Inventory.updateOne(
        { _id: item.inventoryId, companyId: req.companyId },
        { $inc: { quantity: -Number(item.quantity || 0) } }
      );
    }
    if (purchaseOrder.vendorId) {
      await Vendor.updateOne(
        { _id: purchaseOrder.vendorId, companyId: req.companyId },
        { $inc: { payableBalance: toDecimal128(toDecimal(purchaseOrder.total).negated()) } }
      );
    }
    throw err;
  }

  purchaseOrder.status = 'received';
  if (!purchaseOrder.receivedDate) purchaseOrder.receivedDate = new Date();
  await purchaseOrder.save();

  await logActivity(req, {
    action: 'receive',
    module: 'purchases',
    entityType: 'PurchaseOrder',
    entityId: purchaseOrder._id,
    description: `Received purchase order ${purchaseOrder.purchaseNumber}`,
  });
  return ApiResponse.ok(res, purchaseOrder);
});

const cancel = asyncHandler(async (req, res) => {
  const purchaseOrder = await PurchaseOrder.findOne({ _id: req.params.id, companyId: req.companyId });
  if (!purchaseOrder) throw ApiError.notFound('Purchase order not found');
  if (purchaseOrder.status === 'received') throw ApiError.badRequest('Cannot cancel a received purchase order');
  if (purchaseOrder.journalEntryId) {
    await accounting.voidJournalEntry(purchaseOrder.journalEntryId, req.companyId, req.user._id);
  }
  purchaseOrder.status = 'cancelled';
  await purchaseOrder.save();
  return ApiResponse.ok(res, purchaseOrder);
});

const remove = asyncHandler(async (req, res) => {
  const purchaseOrder = await PurchaseOrder.findOne({ _id: req.params.id, companyId: req.companyId });
  if (!purchaseOrder) throw ApiError.notFound('Purchase order not found');
  if (purchaseOrder.journalEntryId) {
    await accounting.voidJournalEntry(purchaseOrder.journalEntryId, req.companyId, req.user._id);
  }
  await purchaseOrder.deleteOne();
  return ApiResponse.ok(res, { id: purchaseOrder._id }, null, 'Deleted');
});

const summary = asyncHandler(async (req, res) => {
  const orders = await PurchaseOrder.find({ companyId: req.companyId }).lean({ getters: true });
  let totalValue = toDecimal(0);
  let receivedValue = toDecimal(0);
  let pendingCount = 0;
  let receivedCount = 0;

  for (const order of orders) {
    const value = toDecimal(order.total);
    totalValue = totalValue.plus(value);
    if (order.status === 'received') {
      receivedValue = receivedValue.plus(value);
      receivedCount += 1;
    } else if (order.status !== 'cancelled') {
      pendingCount += 1;
    }
  }

  return ApiResponse.ok(res, {
    orderCount: orders.length,
    pendingCount,
    receivedCount,
    totalValue: Number(totalValue.toFixed(2)),
    receivedValue: Number(receivedValue.toFixed(2)),
  });
});

module.exports = { ...base, create, update, receive, cancel, remove, summary };
