const mongoose = require('mongoose');
const { INVOICE_STATUS } = require('../config/constants');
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

const invoiceSchema = new mongoose.Schema(
  {
    companyId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Company',
      required: true,
      index: true,
    },
    invoiceNumber: { type: String, required: true },
    clientId: { type: mongoose.Schema.Types.ObjectId, ref: 'Client' },
    vendorId: { type: mongoose.Schema.Types.ObjectId, ref: 'Vendor' },
    projectId: { type: mongoose.Schema.Types.ObjectId, ref: 'Project' },
    quotationId: { type: mongoose.Schema.Types.ObjectId, ref: 'Quotation' },
    headId: { type: mongoose.Schema.Types.ObjectId, ref: 'AccountHead' },
    issueDate: { type: Date, default: Date.now },
    dueDate: { type: Date },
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
    amountPaid: {
      type: mongoose.Schema.Types.Decimal128,
      default: () => toDecimal128(0),
      get: (v) => (v ? Number(v.toString()) : 0),
    },
    balance: {
      type: mongoose.Schema.Types.Decimal128,
      default: () => toDecimal128(0),
      get: (v) => (v ? Number(v.toString()) : 0),
    },
    currency: { type: String, default: 'PKR' },
    status: { type: String, enum: INVOICE_STATUS, default: 'draft' },
    channel: { type: String, enum: ['manual', 'pos'], default: 'manual' },
    notes: { type: String },
    terms: { type: String },
    customFields: { type: Map, of: mongoose.Schema.Types.Mixed, default: {} },
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    journalEntryId: { type: mongoose.Schema.Types.ObjectId, ref: 'JournalEntry' },
  },
  { timestamps: true, toJSON: { getters: true }, toObject: { getters: true } }
);

invoiceSchema.index({ companyId: 1, invoiceNumber: 1 }, { unique: true });
invoiceSchema.index({ companyId: 1, clientId: 1 });
invoiceSchema.index({ companyId: 1, vendorId: 1 });
invoiceSchema.index({ companyId: 1, status: 1 });

module.exports = mongoose.model('Invoice', invoiceSchema);
