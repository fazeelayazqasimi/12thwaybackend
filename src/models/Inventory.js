const mongoose = require('mongoose');
const { toDecimal128 } = require('../utils/money');

const inventorySchema = new mongoose.Schema(
  {
    companyId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Company',
      required: true,
      index: true,
    },
    name: { type: String, required: true, trim: true },
    sku: { type: String, required: true, trim: true },
    category: { type: String, trim: true },
    headId: { type: mongoose.Schema.Types.ObjectId, ref: 'AccountHead' },
    subHeadId: { type: mongoose.Schema.Types.ObjectId, ref: 'AccountHead' },
    quantity: { type: Number, default: 0, min: 0 },
    unit: { type: String, default: 'unit' },
    unitCost: {
      type: mongoose.Schema.Types.Decimal128,
      default: () => toDecimal128(0),
      get: (v) => (v ? Number(v.toString()) : 0),
    },
    unitPrice: {
      type: mongoose.Schema.Types.Decimal128,
      default: () => toDecimal128(0),
      get: (v) => (v ? Number(v.toString()) : 0),
    },
    reorderLevel: { type: Number, default: 0, min: 0 },
    location: { type: String },
    status: { type: String, enum: ['active', 'discontinued'], default: 'active' },
    notes: { type: String },
  },
  { timestamps: true, toJSON: { getters: true }, toObject: { getters: true } }
);

inventorySchema.index({ companyId: 1, sku: 1 }, { unique: true });

module.exports = mongoose.model('Inventory', inventorySchema);
