const asyncHandler = require('../utils/asyncHandler');
const ApiError = require('../utils/ApiError');
const { ApiResponse } = require('../utils/ApiResponse');
const { Payment, Invoice, Expense } = require('../models');
const { buildCrud } = require('./crudFactory');
const { nextNumber } = require('../services/sequenceService');
const { postPayment } = require('../services/postingService');
const { toDecimal128, toDecimal } = require('../utils/money');
const { logActivity } = require('../services/auditService');

const base = buildCrud(Payment, {
  searchFields: ['paymentNumber', 'reference', 'notes'],
  filterFields: ['status', 'method', 'direction', 'invoiceId', 'vendorId', 'clientId'],
  populate: ['invoiceId', 'expenseId', 'vendorId', 'clientId', 'accountId'],
  module: 'payments',
});

const create = asyncHandler(async (req, res) => {
  const { amount, invoiceId, expenseId, direction = 'incoming', ...rest } = req.body;
  const amt = toDecimal(amount);
  if (amt.lte(0)) throw ApiError.badRequest('Payment amount must be greater than zero');

  let invoice = null;
  if (invoiceId) {
    invoice = await Invoice.findOne({ _id: invoiceId, companyId: req.companyId });
    if (!invoice) throw ApiError.notFound('Invoice not found');
    if (invoice.status === 'void') throw ApiError.badRequest('Cannot pay a void invoice');
    const balance = toDecimal(invoice.balance);
    if (amt.gt(balance)) throw ApiError.badRequest(`Payment exceeds outstanding balance (${balance.toFixed(2)})`);
  }

  let expense = null;
  if (expenseId) {
    expense = await Expense.findOne({ _id: expenseId, companyId: req.companyId });
    if (!expense) throw ApiError.notFound('Expense not found');
  }

  const paymentNumber = rest.paymentNumber || (await nextNumber(req.companyId, direction === 'incoming' ? 'receipt' : 'payment', direction === 'incoming' ? 'RCT' : 'PAY'));

  const payment = await Payment.create({
    ...rest,
    companyId: req.companyId,
    paymentNumber,
    direction,
    amount: toDecimal128(amt),
    invoiceId: invoice ? invoice._id : undefined,
    expenseId: expense ? expense._id : undefined,
    clientId: rest.clientId || invoice?.clientId,
    vendorId: rest.vendorId || expense?.vendorId,
    status: 'completed',
    createdBy: req.user._id,
  });

  try {
    await postPayment(payment, req.user._id);
  } catch (err) {
    await payment.deleteOne();
    throw err;
  }

  if (invoice) {
    const newPaid = toDecimal(invoice.amountPaid).plus(amt);
    const newBalance = toDecimal(invoice.total).minus(newPaid);
    invoice.amountPaid = toDecimal128(newPaid);
    invoice.balance = toDecimal128(newBalance.isNegative() ? 0 : newBalance);
    invoice.status = newBalance.lte(0) ? 'paid' : 'partial';
    await invoice.save();
  }

  if (expense) {
    expense.status = 'paid';
    expense.paidAt = new Date();
    await expense.save();
  }

  await logActivity(req, { action: 'create', module: 'payments', entityType: 'Payment', entityId: payment._id, description: `Recorded payment ${payment.paymentNumber}` });
  return ApiResponse.created(res, payment);
});

const remove = asyncHandler(async (req, res) => {
  const payment = await Payment.findOne({ _id: req.params.id, companyId: req.companyId });
  if (!payment) throw ApiError.notFound('Payment not found');
  if (payment.journalEntryId) throw ApiError.badRequest('Posted payments cannot be deleted');
  await payment.deleteOne();
  return ApiResponse.ok(res, { id: payment._id }, null, 'Deleted');
});

module.exports = { ...base, create, remove };
