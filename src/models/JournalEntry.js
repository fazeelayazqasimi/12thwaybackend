const mongoose = require('mongoose');
const { JOURNAL_STATUS, JOURNAL_SOURCE } = require('../config/constants');
const { toDecimal128 } = require('../utils/money');

const journalLineSchema = new mongoose.Schema(
  {
    accountId: { type: mongoose.Schema.Types.ObjectId, ref: 'ChartOfAccount', required: true },
    description: { type: String },
    debit: {
      type: mongoose.Schema.Types.Decimal128,
      default: () => toDecimal128(0),
      get: (v) => (v ? Number(v.toString()) : 0),
    },
    credit: {
      type: mongoose.Schema.Types.Decimal128,
      default: () => toDecimal128(0),
      get: (v) => (v ? Number(v.toString()) : 0),
    },
  },
  { _id: false }
);

const journalEntrySchema = new mongoose.Schema(
  {
    companyId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Company',
      required: true,
      index: true,
    },
    entryNumber: { type: String, required: true },
    date: { type: Date, default: Date.now },
    description: { type: String, required: true },
    reference: { type: String },
    source: { type: String, enum: JOURNAL_SOURCE, default: 'manual' },
    sourceId: { type: mongoose.Schema.Types.ObjectId },
    status: { type: String, enum: JOURNAL_STATUS, default: 'draft' },
    lines: {
      type: [journalLineSchema],
      validate: {
        validator: (lines) => Array.isArray(lines) && lines.length >= 2,
        message: 'A journal entry must contain at least two lines',
      },
    },
    totalDebit: {
      type: mongoose.Schema.Types.Decimal128,
      default: () => toDecimal128(0),
      get: (v) => (v ? Number(v.toString()) : 0),
    },
    totalCredit: {
      type: mongoose.Schema.Types.Decimal128,
      default: () => toDecimal128(0),
      get: (v) => (v ? Number(v.toString()) : 0),
    },
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    postedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    postedAt: { type: Date },
    voidedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    voidedAt: { type: Date },
    reversalOf: { type: mongoose.Schema.Types.ObjectId, ref: 'JournalEntry' },
    notes: { type: String },
  },
  { timestamps: true, toJSON: { getters: true }, toObject: { getters: true } }
);

journalEntrySchema.index({ companyId: 1, entryNumber: 1 }, { unique: true });
journalEntrySchema.index({ companyId: 1, date: 1 });
journalEntrySchema.index({ companyId: 1, status: 1 });
journalEntrySchema.index({ companyId: 1, 'lines.accountId': 1 });

module.exports = mongoose.model('JournalEntry', journalEntrySchema);
