const mongoose = require('mongoose');
const { PARTNER_ROLES } = require('../config/constants');
const { toDecimal128 } = require('../utils/money');

const partnerSchema = new mongoose.Schema(
  {
    companyId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Company',
      required: true,
      index: true,
    },
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    name: { type: String, required: true, trim: true },
    role: { type: String, enum: PARTNER_ROLES, required: true },
    title: { type: String, trim: true },
    email: { type: String, lowercase: true, trim: true },
    phone: { type: String, trim: true },
    ownershipPercentage: { type: Number, default: 0, min: 0, max: 100 },
    profitSharePercentage: { type: Number, default: 0, min: 0, max: 100 },
    votingRightsPercentage: { type: Number, default: 0, min: 0, max: 100 },
    investmentCommitment: {
      type: mongoose.Schema.Types.Decimal128,
      default: () => toDecimal128(0),
      get: (v) => (v ? Number(v.toString()) : 0),
    },
    capitalContributed: {
      type: mongoose.Schema.Types.Decimal128,
      default: () => toDecimal128(0),
      get: (v) => (v ? Number(v.toString()) : 0),
    },
    joinedAt: { type: Date, default: Date.now },
    isActive: { type: Boolean, default: true },
    notes: { type: String },
  },
  {
    timestamps: true,
    toJSON: { getters: true },
    toObject: { getters: true },
  }
);

partnerSchema.index({ companyId: 1, name: 1 });

module.exports = mongoose.model('Partner', partnerSchema);
