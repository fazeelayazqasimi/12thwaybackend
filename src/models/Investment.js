const mongoose = require('mongoose');
const { INVESTMENT_STATUS } = require('../config/constants');
const { toDecimal128 } = require('../utils/money');

const investmentSchema = new mongoose.Schema(
  {
    companyId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Company',
      required: true,
      index: true,
    },
    investorId: { type: mongoose.Schema.Types.ObjectId, ref: 'Investor' },
    partnerId: { type: mongoose.Schema.Types.ObjectId, ref: 'Partner' },
    amount: {
      type: mongoose.Schema.Types.Decimal128,
      default: () => toDecimal128(0),
      get: (v) => (v ? Number(v.toString()) : 0),
    },
    type: { type: String, enum: ['equity', 'debt', 'convertible'], default: 'equity' },
    date: { type: Date, default: Date.now },
    status: { type: String, enum: INVESTMENT_STATUS, default: 'active' },
    description: { type: String },
    journalEntryId: { type: mongoose.Schema.Types.ObjectId, ref: 'JournalEntry' },
  },
  { timestamps: true, toJSON: { getters: true }, toObject: { getters: true } }
);

investmentSchema.index({ companyId: 1, status: 1 });

module.exports = mongoose.model('Investment', investmentSchema);
