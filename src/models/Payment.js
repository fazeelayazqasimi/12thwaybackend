const mongoose = require('mongoose');
const { PAYMENT_STATUS, PAYMENT_METHODS } = require('../config/constants');
const { toDecimal128 } = require('../utils/money');

const paymentSchema = new mongoose.Schema(
  {
    companyId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Company',
      required: true,
      index: true,
    },
    paymentNumber: { type: String, required: true },
    direction: { type: String, enum: ['incoming', 'outgoing'], default: 'incoming' },
    invoiceId: { type: mongoose.Schema.Types.ObjectId, ref: 'Invoice' },
    vendorId: { type: mongoose.Schema.Types.ObjectId, ref: 'Vendor' },
    clientId: { type: mongoose.Schema.Types.ObjectId, ref: 'Client' },
    expenseId: { type: mongoose.Schema.Types.ObjectId, ref: 'Expense' },
    amount: {
      type: mongoose.Schema.Types.Decimal128,
      default: () => toDecimal128(0),
      get: (v) => (v ? Number(v.toString()) : 0),
    },
    currency: { type: String, default: 'PKR' },
    method: { type: String, enum: PAYMENT_METHODS, default: 'cash' },
    reference: { type: String },
    date: { type: Date, default: Date.now },
    status: { type: String, enum: PAYMENT_STATUS, default: 'completed' },
    accountId: { type: mongoose.Schema.Types.ObjectId, ref: 'Account' },
    notes: { type: String },
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    journalEntryId: { type: mongoose.Schema.Types.ObjectId, ref: 'JournalEntry' },
  },
  { timestamps: true, toJSON: { getters: true }, toObject: { getters: true } }
);

paymentSchema.index({ companyId: 1, paymentNumber: 1 }, { unique: true });
paymentSchema.index({ companyId: 1, invoiceId: 1 });

module.exports = mongoose.model('Payment', paymentSchema);
