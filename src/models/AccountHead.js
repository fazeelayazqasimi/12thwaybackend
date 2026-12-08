const mongoose = require('mongoose');
const { ACCOUNT_TYPES, NORMAL_BALANCE } = require('../config/constants');
const { toDecimal128 } = require('../utils/money');

const accountHeadSchema = new mongoose.Schema(
  {
    companyId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Company',
      required: true,
      index: true,
    },
    name: { type: String, required: true, trim: true },
    code: { type: String, trim: true },
    parentId: { type: mongoose.Schema.Types.ObjectId, ref: 'AccountHead', default: null },
    type: { type: String, enum: ACCOUNT_TYPES },
    subtype: { type: String, trim: true },
    normalBalance: {
      type: String,
      enum: NORMAL_BALANCE,
      default: function defaultNormal() {
        return ['asset', 'expense'].includes(this.type) ? 'debit' : 'credit';
      },
    },
    openingBalance: {
      type: mongoose.Schema.Types.Decimal128,
      default: () => toDecimal128(0),
      get: (v) => (v ? Number(v.toString()) : 0),
    },
    isSystem: { type: Boolean, default: false },
    systemKey: { type: String, trim: true },
    description: { type: String },
    isActive: { type: Boolean, default: true },
  },
  { timestamps: true, toJSON: { getters: true }, toObject: { getters: true } }
);

accountHeadSchema.index({ companyId: 1, parentId: 1 });
accountHeadSchema.index({ companyId: 1, name: 1 });
accountHeadSchema.index({ companyId: 1, systemKey: 1 }, { unique: true, sparse: true });

module.exports = mongoose.model('AccountHead', accountHeadSchema);
