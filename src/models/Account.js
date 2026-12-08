const mongoose = require('mongoose');
const { toDecimal128 } = require('../utils/money');

const accountSchema = new mongoose.Schema(
  {
    companyId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Company',
      required: true,
      index: true,
    },
    name: { type: String, required: true, trim: true },
    accountNumber: { type: String, trim: true },
    type: {
      type: String,
      enum: ['bank', 'cash', 'wallet', 'credit_card'],
      default: 'bank',
    },
    chartOfAccountId: { type: mongoose.Schema.Types.ObjectId, ref: 'ChartOfAccount' },
    headId: { type: mongoose.Schema.Types.ObjectId, ref: 'AccountHead' },
    bankName: { type: String, trim: true },
    openingBalance: {
      type: mongoose.Schema.Types.Decimal128,
      default: () => toDecimal128(0),
      get: (v) => (v ? Number(v.toString()) : 0),
    },
    currentBalance: {
      type: mongoose.Schema.Types.Decimal128,
      default: () => toDecimal128(0),
      get: (v) => (v ? Number(v.toString()) : 0),
    },
    currency: { type: String, default: 'PKR' },
    isDefault: { type: Boolean, default: false },
    isActive: { type: Boolean, default: true },
  },
  { timestamps: true, toJSON: { getters: true }, toObject: { getters: true } }
);

accountSchema.index({ companyId: 1, name: 1 });

module.exports = mongoose.model('Account', accountSchema);
