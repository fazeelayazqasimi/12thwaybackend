const mongoose = require('mongoose');
const { ACCOUNT_TYPES, NORMAL_BALANCE } = require('../config/constants');
const { toDecimal128 } = require('../utils/money');

const chartOfAccountSchema = new mongoose.Schema(
  {
    companyId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Company',
      required: true,
      index: true,
    },
    code: { type: String, required: true, trim: true },
    name: { type: String, required: true, trim: true },
    type: { type: String, enum: ACCOUNT_TYPES, required: true },
    subtype: { type: String, trim: true },
    parentId: { type: mongoose.Schema.Types.ObjectId, ref: 'ChartOfAccount' },
    normalBalance: {
      type: String,
      enum: NORMAL_BALANCE,
      default: function defaultNormal() {
        return ['asset', 'expense'].includes(this.type) ? 'debit' : 'credit';
      },
    },
    description: { type: String },
    openingBalance: {
      type: mongoose.Schema.Types.Decimal128,
      default: () => toDecimal128(0),
      get: (v) => (v ? Number(v.toString()) : 0),
    },
    isSystem: { type: Boolean, default: false },
    isActive: { type: Boolean, default: true },
  },
  { timestamps: true, toJSON: { getters: true }, toObject: { getters: true } }
);

chartOfAccountSchema.index({ companyId: 1, code: 1 }, { unique: true });
chartOfAccountSchema.index({ companyId: 1, type: 1 });

module.exports = mongoose.model('ChartOfAccount', chartOfAccountSchema);
