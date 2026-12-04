const mongoose = require('mongoose');
const { DISTRIBUTION_STATUS } = require('../config/constants');
const { toDecimal128 } = require('../utils/money');

const distributionLineSchema = new mongoose.Schema(
  {
    partnerId: { type: mongoose.Schema.Types.ObjectId, ref: 'Partner', required: true },
    partnerName: { type: String },
    percentage: { type: Number, default: 0 },
    amount: {
      type: mongoose.Schema.Types.Decimal128,
      default: () => toDecimal128(0),
      get: (v) => (v ? Number(v.toString()) : 0),
    },
    status: { type: String, enum: DISTRIBUTION_STATUS, default: 'draft' },
    paidAt: { type: Date },
  },
  { _id: false }
);

const partnerDistributionSchema = new mongoose.Schema(
  {
    companyId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Company',
      required: true,
      index: true,
    },
    distributionNumber: { type: String, required: true },
    periodStart: { type: Date, required: true },
    periodEnd: { type: Date, required: true },
    totalNetProfit: {
      type: mongoose.Schema.Types.Decimal128,
      default: () => toDecimal128(0),
      get: (v) => (v ? Number(v.toString()) : 0),
    },
    reservePercentage: { type: Number, default: 40 },
    reserveAmount: {
      type: mongoose.Schema.Types.Decimal128,
      default: () => toDecimal128(0),
      get: (v) => (v ? Number(v.toString()) : 0),
    },
    distributablePercentage: { type: Number, default: 60 },
    distributableAmount: {
      type: mongoose.Schema.Types.Decimal128,
      default: () => toDecimal128(0),
      get: (v) => (v ? Number(v.toString()) : 0),
    },
    distributions: { type: [distributionLineSchema], default: [] },
    status: { type: String, enum: DISTRIBUTION_STATUS, default: 'draft' },
    approvedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    approvedAt: { type: Date },
    journalEntryId: { type: mongoose.Schema.Types.ObjectId, ref: 'JournalEntry' },
    notes: { type: String },
  },
  { timestamps: true, toJSON: { getters: true }, toObject: { getters: true } }
);

partnerDistributionSchema.index({ companyId: 1, distributionNumber: 1 }, { unique: true });

module.exports = mongoose.model('PartnerDistribution', partnerDistributionSchema);
