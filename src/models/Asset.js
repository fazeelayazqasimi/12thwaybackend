const mongoose = require('mongoose');
const { ASSET_STATUS } = require('../config/constants');
const { toDecimal128 } = require('../utils/money');

const assetSchema = new mongoose.Schema(
  {
    companyId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Company',
      required: true,
      index: true,
    },
    name: { type: String, required: true, trim: true },
    code: { type: String, trim: true },
    category: { type: String, trim: true },
    headId: { type: mongoose.Schema.Types.ObjectId, ref: 'AccountHead' },
    subHeadId: { type: mongoose.Schema.Types.ObjectId, ref: 'AccountHead' },
    purchaseDate: { type: Date },
    purchaseCost: {
      type: mongoose.Schema.Types.Decimal128,
      default: () => toDecimal128(0),
      get: (v) => (v ? Number(v.toString()) : 0),
    },
    salvageValue: {
      type: mongoose.Schema.Types.Decimal128,
      default: () => toDecimal128(0),
      get: (v) => (v ? Number(v.toString()) : 0),
    },
    usefulLifeYears: { type: Number, default: 5, min: 0 },
    accumulatedDepreciation: {
      type: mongoose.Schema.Types.Decimal128,
      default: () => toDecimal128(0),
      get: (v) => (v ? Number(v.toString()) : 0),
    },
    currentValue: {
      type: mongoose.Schema.Types.Decimal128,
      default: () => toDecimal128(0),
      get: (v) => (v ? Number(v.toString()) : 0),
    },
    status: { type: String, enum: ASSET_STATUS, default: 'active' },
    location: { type: String },
    assignedTo: { type: String },
    notes: { type: String },
  },
  { timestamps: true, toJSON: { getters: true }, toObject: { getters: true } }
);

assetSchema.index({ companyId: 1, status: 1 });

module.exports = mongoose.model('Asset', assetSchema);
