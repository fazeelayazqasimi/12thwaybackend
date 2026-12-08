const mongoose = require('mongoose');
const { QUOTATION_STATUS } = require('../config/constants');
const { toDecimal128 } = require('../utils/money');

const lineSchema = new mongoose.Schema(
  {
    description: { type: String, required: true },
    inventoryId: { type: mongoose.Schema.Types.ObjectId, ref: 'Inventory' },
    typeId: { type: mongoose.Schema.Types.ObjectId, ref: 'ItemType' },
    headId: { type: mongoose.Schema.Types.ObjectId, ref: 'AccountHead' },
    quantity: { type: Number, default: 1, min: 0 },
    rate: {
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

const quotationSchema = new mongoose.Schema(
  {
    companyId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Company',
      required: true,
      index: true,
    },
    quotationNumber: { type: String, required: true },
    clientId: { type: mongoose.Schema.Types.ObjectId, ref: 'Client' },
    leadId: { type: mongoose.Schema.Types.ObjectId, ref: 'Lead' },
    headId: { type: mongoose.Schema.Types.ObjectId, ref: 'AccountHead' },
    issueDate: { type: Date, default: Date.now },
    validUntil: { type: Date },
    items: { type: [lineSchema], default: [] },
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
    status: { type: String, enum: QUOTATION_STATUS, default: 'draft' },
    notes: { type: String },
    terms: { type: String },
    convertedInvoiceId: { type: mongoose.Schema.Types.ObjectId, ref: 'Invoice' },
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  },
  { timestamps: true, toJSON: { getters: true }, toObject: { getters: true } }
);

quotationSchema.index({ companyId: 1, quotationNumber: 1 }, { unique: true });

module.exports = mongoose.model('Quotation', quotationSchema);
