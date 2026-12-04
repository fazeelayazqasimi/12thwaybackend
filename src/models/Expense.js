const mongoose = require('mongoose');
const { EXPENSE_STATUS, PAYMENT_METHODS } = require('../config/constants');
const { toDecimal128 } = require('../utils/money');

const expenseSchema = new mongoose.Schema(
  {
    companyId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Company',
      required: true,
      index: true,
    },
    expenseNumber: { type: String, required: true },
    vendorId: { type: mongoose.Schema.Types.ObjectId, ref: 'Vendor' },
    category: { type: String, trim: true },
    headId: { type: mongoose.Schema.Types.ObjectId, ref: 'AccountHead' },
    subHeadId: { type: mongoose.Schema.Types.ObjectId, ref: 'AccountHead' },
    description: { type: String, required: true },
    amount: {
      type: mongoose.Schema.Types.Decimal128,
      default: () => toDecimal128(0),
      get: (v) => (v ? Number(v.toString()) : 0),
    },
    taxAmount: {
      type: mongoose.Schema.Types.Decimal128,
      default: () => toDecimal128(0),
      get: (v) => (v ? Number(v.toString()) : 0),
    },
    total: {
      type: mongoose.Schema.Types.Decimal128,
      default: () => toDecimal128(0),
      get: (v) => (v ? Number(v.toString()) : 0),
    },
    expenseAccountId: { type: mongoose.Schema.Types.ObjectId, ref: 'ChartOfAccount' },
    paymentAccountId: { type: mongoose.Schema.Types.ObjectId, ref: 'Account' },
    paymentMethod: { type: String, enum: PAYMENT_METHODS, default: 'cash' },
    status: { type: String, enum: EXPENSE_STATUS, default: 'pending' },
    date: { type: Date, default: Date.now },
    paidAt: { type: Date },
    isPayable: { type: Boolean, default: false },
    notes: { type: String },
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    journalEntryId: { type: mongoose.Schema.Types.ObjectId, ref: 'JournalEntry' },
  },
  { timestamps: true, toJSON: { getters: true }, toObject: { getters: true } }
);

expenseSchema.index({ companyId: 1, expenseNumber: 1 }, { unique: true });
expenseSchema.index({ companyId: 1, status: 1 });

module.exports = mongoose.model('Expense', expenseSchema);
