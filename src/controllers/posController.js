const asyncHandler = require('../utils/asyncHandler');
const ApiError = require('../utils/ApiError');
const { ApiResponse } = require('../utils/ApiResponse');
const { Invoice, Payment, Client, Inventory, ItemType } = require('../models');
const { nextNumber } = require('../services/sequenceService');
const { computeDocumentTotals, postInvoice, postPayment } = require('../services/postingService');
const { toDecimal128, toDecimal } = require('../utils/money');
const { logActivity } = require('../services/auditService');

const PAYMENT_METHODS = ['cash', 'bank_transfer', 'card', 'cheque', 'online', 'other'];

const products = asyncHandler(async (req, res) => {
  const { q, typeId } = req.query;
  const filter = { companyId: req.companyId, status: 'active' };
  if (typeId) {
    const types = await ItemType.find({ companyId: req.companyId }).select('_id parentId').lean();
    const subset = new Set([String(typeId)]);
    let grew = true;
    while (grew) {
      grew = false;
      types.forEach((type) => {
        if (type.parentId && subset.has(String(type.parentId)) && !subset.has(String(type._id))) {
          subset.add(String(type._id));
          grew = true;
        }
      });
    }
    filter.typeId = { $in: Array.from(subset) };
  }
  if (q) {
    const regex = new RegExp(String(q).replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
    filter.$or = [{ name: regex }, { sku: regex }];
  }

  const docs = await Inventory.find(filter).sort('name').limit(500).lean({ getters: true });
  const items = docs.map((doc) => ({
    id: doc._id,
    name: doc.name,
    sku: doc.sku,
    typeId: doc.typeId,
    quantity: doc.quantity,
    unit: doc.unit,
    unitPrice: Number(doc.unitPrice || 0),
    unitCost: Number(doc.unitCost || 0),
  }));

  return ApiResponse.ok(res, { items });
});

const summary = asyncHandler(async (req, res) => {
  const start = new Date();
  start.setHours(0, 0, 0, 0);

  const invoices = await Invoice.find({ companyId: req.companyId, channel: 'pos', createdAt: { $gte: start } }).lean({
    getters: true,
  });
  let sales = toDecimal(0);
  let itemsSold = 0;
  for (const invoice of invoices) {
    sales = sales.plus(toDecimal(invoice.total));
    for (const item of invoice.items || []) itemsSold += Number(item.quantity || 0);
  }

  const lowStock = await Inventory.countDocuments({
    companyId: req.companyId,
    status: 'active',
    $expr: { $lte: ['$quantity', '$reorderLevel'] },
  });

  return ApiResponse.ok(res, {
    salesToday: Number(sales.toFixed(2)),
    receiptsToday: invoices.length,
    itemsSold,
    lowStock,
  });
});

const checkout = asyncHandler(async (req, res) => {
  const { items = [], clientId, discount = 0, method = 'cash', notes } = req.body;
  if (!Array.isArray(items) || items.length === 0) {
    throw ApiError.badRequest('The cart is empty');
  }

  const quantities = new Map();
  for (const item of items) {
    const qty = Number(item.quantity || 0);
    if (!item.inventoryId || qty <= 0) continue;
    quantities.set(String(item.inventoryId), (quantities.get(String(item.inventoryId)) || 0) + qty);
  }
  if (quantities.size === 0) throw ApiError.badRequest('The cart is empty');

  const inventoryDocs = await Inventory.find({
    _id: { $in: Array.from(quantities.keys()) },
    companyId: req.companyId,
  });
  const inventoryMap = new Map(inventoryDocs.map((doc) => [String(doc._id), doc]));

  const invoiceItems = [];
  for (const [inventoryId, qty] of quantities.entries()) {
    const product = inventoryMap.get(inventoryId);
    if (!product) throw ApiError.notFound('A product in the cart no longer exists');
    if (product.status !== 'active') throw ApiError.badRequest(`${product.name} is not available`);
    if (qty > product.quantity) {
      throw ApiError.badRequest(`Only ${product.quantity} ${product.unit || 'unit'}(s) of ${product.name} available`);
    }
    invoiceItems.push({
      description: product.name,
      typeId: product.typeId,
      quantity: qty,
      rate: Number(product.unitPrice || 0),
      taxRate: 0,
    });
  }

  const totals = computeDocumentTotals(invoiceItems, discount);
  if (totals.total.lte(0)) throw ApiError.badRequest('Cart total must be greater than zero');

  let client;
  if (clientId) {
    client = await Client.findOne({ _id: clientId, companyId: req.companyId });
    if (!client) throw ApiError.notFound('Customer not found');
  } else {
    client = await Client.findOneAndUpdate(
      { companyId: req.companyId, name: 'Walk-in Customer' },
      { $setOnInsert: { companyId: req.companyId, name: 'Walk-in Customer', status: 'active' } },
      { upsert: true, new: true }
    );
  }

  const invoiceNumber = await nextNumber(req.companyId, 'invoice', 'INV');
  const invoice = await Invoice.create({
    companyId: req.companyId,
    invoiceNumber,
    clientId: client._id,
    issueDate: new Date(),
    items: totals.lines,
    subtotal: toDecimal128(totals.subtotal),
    taxTotal: toDecimal128(totals.taxTotal),
    discount: toDecimal128(totals.discount),
    total: toDecimal128(totals.total),
    amountPaid: toDecimal128(0),
    balance: toDecimal128(totals.total),
    status: 'sent',
    channel: 'pos',
    notes,
    createdBy: req.user._id,
  });

  try {
    await postInvoice(invoice, req.user._id);
  } catch (err) {
    await invoice.deleteOne();
    throw err;
  }

  for (const [inventoryId, qty] of quantities.entries()) {
    await Inventory.updateOne({ _id: inventoryId, companyId: req.companyId }, { $inc: { quantity: -qty } });
  }

  const paymentNumber = await nextNumber(req.companyId, 'receipt', 'RCT');
  const payment = await Payment.create({
    companyId: req.companyId,
    paymentNumber,
    direction: 'incoming',
    invoiceId: invoice._id,
    clientId: client._id,
    amount: toDecimal128(totals.total),
    method: PAYMENT_METHODS.includes(method) ? method : 'cash',
    date: new Date(),
    status: 'completed',
    createdBy: req.user._id,
  });

  try {
    await postPayment(payment, req.user._id);
  } catch (err) {
    for (const [inventoryId, qty] of quantities.entries()) {
      await Inventory.updateOne({ _id: inventoryId, companyId: req.companyId }, { $inc: { quantity: qty } });
    }
    await payment.deleteOne();
    throw err;
  }

  invoice.amountPaid = toDecimal128(totals.total);
  invoice.balance = toDecimal128(0);
  invoice.status = 'paid';
  await invoice.save();
  await invoice.populate('clientId');

  await logActivity(req, {
    action: 'create',
    module: 'pos',
    entityType: 'Invoice',
    entityId: invoice._id,
    description: `POS sale ${invoice.invoiceNumber}`,
  });

  return ApiResponse.created(res, { invoice, payment });
});

module.exports = { products, summary, checkout };
