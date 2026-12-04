const mongoose = require('mongoose');
const { PAYMENT_METHODS } = require('../config/constants');
const { toDecimal128 } = require('../utils/money');

const capitalContributionSchema = new mongoose.Schema(
  {
    companyId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Company',
      required: true,
      index: true,
    },
    partnerId: { type: mongoose.Schema.Types.ObjectId, ref: 'Partner', required: true },
    amount: {
      type: mongoose.Schema.Types.Decimal128,
      default: () => toDecimal128(0),
      get: (v) => (v ? Number(v.toString()) : 0),
    },
    date: { type: Date, default: Date.now },
    method: { type: String, enum: PAYMENT_METHODS, default: 'bank_transfer' },
    reference: { type: String },
    notes: { type: String },
    journalEntryId: { type: mongoose.Schema.Types.ObjectId, ref: 'JournalEntry' },
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  },
  { timestamps: true, toJSON: { getters: true }, toObject: { getters: true } }
);

capitalContributionSchema.index({ companyId: 1, partnerId: 1 });

module.exports = mongoose.model('CapitalContribution', capitalContributionSchema);
