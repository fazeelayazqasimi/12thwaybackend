const mongoose = require('mongoose');
const { SERVICE_STATUS } = require('../config/constants');
const { toDecimal128 } = require('../utils/money');

const serviceSchema = new mongoose.Schema(
  {
    companyId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Company',
      required: true,
      index: true,
    },
    name: { type: String, required: true, trim: true },
    description: { type: String },
    category: { type: String, trim: true },
    headId: { type: mongoose.Schema.Types.ObjectId, ref: 'AccountHead' },
    subHeadId: { type: mongoose.Schema.Types.ObjectId, ref: 'AccountHead' },
    price: {
      type: mongoose.Schema.Types.Decimal128,
      default: () => toDecimal128(0),
      get: (v) => (v ? Number(v.toString()) : 0),
    },
    unit: { type: String, default: 'unit' },
    taxRate: { type: Number, default: 0, min: 0, max: 100 },
    status: { type: String, enum: SERVICE_STATUS, default: 'active' },
  },
  { timestamps: true, toJSON: { getters: true }, toObject: { getters: true } }
);

serviceSchema.index({ companyId: 1, name: 1 });

module.exports = mongoose.model('Service', serviceSchema);
