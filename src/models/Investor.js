const mongoose = require('mongoose');
const { INVESTMENT_STATUS } = require('../config/constants');
const { toDecimal128 } = require('../utils/money');

const investorSchema = new mongoose.Schema(
  {
    companyId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Company',
      required: true,
      index: true,
    },
    partnerId: { type: mongoose.Schema.Types.ObjectId, ref: 'Partner' },
    name: { type: String, required: true, trim: true },
    email: { type: String, lowercase: true, trim: true },
    phone: { type: String, trim: true },
    type: {
      type: String,
      enum: ['individual', 'institutional', 'angel', 'other'],
      default: 'individual',
    },
    totalInvested: {
      type: mongoose.Schema.Types.Decimal128,
      default: () => toDecimal128(0),
      get: (v) => (v ? Number(v.toString()) : 0),
    },
    status: { type: String, enum: INVESTMENT_STATUS, default: 'active' },
    notes: { type: String },
  },
  { timestamps: true, toJSON: { getters: true }, toObject: { getters: true } }
);

investorSchema.index({ companyId: 1, name: 1 });

module.exports = mongoose.model('Investor', investorSchema);
