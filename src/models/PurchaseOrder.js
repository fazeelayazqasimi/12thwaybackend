const mongoose = require('mongoose');
const { PURCHASE_STATUS } = require('../config/constants');
const { toDecimal128 } = require('../utils/money');

const purchaseLineSchema = new mongoose.Schema(
  {
    inventoryId: { type: mongoose.Schema.Types.ObjectId, ref: 'Inventory' },
    typeId: { type: mongoose.Schema.Types.ObjectId, ref: 'ItemType' },
    headId: { type: mongoose.Schema.Types.ObjectId, ref: 'AccountHead' },
    description: { type: String, required: true },
    quantity: { type: Number, default: 1, min: 0 },
    unitCost: {
      type: mongoose.Schema.Types.Decimal128,
      default: () => toDecimal128(0),
      get: (v) => (v ? Number(v.toString()) : 0),
    },
    taxRate: { type: Number, default: 0 },
    amount: {
      type: mongoose.Schema.Types.Decimal128,
      default: () => toDecimal128(0),
      get: (v) => (v ? Number(v.toString()) : 0),
    },
  },
  { _id: false }
);

const purchaseOrderSchema = new mongoose.Schema(
  {
    companyId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Company',
      required: true,
      index: true,
    },
    purchaseNumber: { type: String, required: true },
    vendorId: { type: mongoose.Schema.Types.ObjectId, ref: 'Vendor' },
    headId: { type: mongoose.Schema.Types.ObjectId, ref: 'AccountHead' },
    status: { type: String, enum: PURCHASE_STATUS, default: 'draft' },
    orderDate: { type: Date, default: Date.now },
    expectedDate: { type: Date },
    receivedDate: { type: Date },
    items: { type: [purchaseLineSchema], default: [] },
    subtotal: {
      type: mongoose.Schema.Types.Decimal128,
      default: () => toDecimal128(0),
      get: (v) => (v ? Number(v.toString()) : 0),
    },
    taxTotal: {
      type: mongoose.Schema.Types.Decimal128,
      default: () => toDecimal128(0),
      get: (v) => (v ? Number(v.toString()) : 0),
    },
    discount: {
      type: mongoose.Schema.Types.Decimal128,
      default: () => toDecimal128(0),
      get: (v) => (v ? Number(v.toString()) : 0),
    },
    total: {
      type: mongoose.Schema.Types.Decimal128,
      default: () => toDecimal128(0),
      get: (v) => (v ? Number(v.toString()) : 0),
    },
    currency: { type: String, default: 'PKR' },
    notes: { type: String },
    customFields: { type: Map, of: mongoose.Schema.Types.Mixed, default: {} },
    journalEntryId: { type: mongoose.Schema.Types.ObjectId, ref: 'JournalEntry' },
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  },
  { timestamps: true, toJSON: { getters: true }, toObject: { getters: true } }
);

purchaseOrderSchema.index({ companyId: 1, purchaseNumber: 1 }, { unique: true });
purchaseOrderSchema.index({ companyId: 1, vendorId: 1 });
purchaseOrderSchema.index({ companyId: 1, status: 1 });

module.exports = mongoose.model('PurchaseOrder', purchaseOrderSchema);
