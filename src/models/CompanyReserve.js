const mongoose = require('mongoose');
const { toDecimal128 } = require('../utils/money');

const companyReserveSchema = new mongoose.Schema(
  {
    companyId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Company',
      required: true,
      index: true,
    },
    name: { type: String, required: true, trim: true },
    type: {
      type: String,
      enum: ['general', 'statutory', 'expansion', 'emergency'],
      default: 'general',
    },
    balance: {
      type: mongoose.Schema.Types.Decimal128,
      default: () => toDecimal128(0),
      get: (v) => (v ? Number(v.toString()) : 0),
    },
    targetAmount: {
      type: mongoose.Schema.Types.Decimal128,
      default: () => toDecimal128(0),
      get: (v) => (v ? Number(v.toString()) : 0),
    },
    reservePercentage: { type: Number, default: 40, min: 0, max: 100 },
    description: { type: String },
    isActive: { type: Boolean, default: true },
  },
  { timestamps: true, toJSON: { getters: true }, toObject: { getters: true } }
);

companyReserveSchema.index({ companyId: 1, name: 1 }, { unique: true });

module.exports = mongoose.model('CompanyReserve', companyReserveSchema);
