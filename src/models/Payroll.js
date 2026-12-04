const mongoose = require('mongoose');
const { toDecimal128 } = require('../utils/money');

const payrollItemSchema = new mongoose.Schema(
  {
    employeeId: { type: mongoose.Schema.Types.ObjectId, ref: 'Employee', required: true },
    employeeName: { type: String },
    baseSalary: {
      type: mongoose.Schema.Types.Decimal128,
      default: () => toDecimal128(0),
      get: (v) => (v ? Number(v.toString()) : 0),
    },
    allowances: {
      type: mongoose.Schema.Types.Decimal128,
      default: () => toDecimal128(0),
      get: (v) => (v ? Number(v.toString()) : 0),
    },
    deductions: {
      type: mongoose.Schema.Types.Decimal128,
      default: () => toDecimal128(0),
      get: (v) => (v ? Number(v.toString()) : 0),
    },
    tax: {
      type: mongoose.Schema.Types.Decimal128,
      default: () => toDecimal128(0),
      get: (v) => (v ? Number(v.toString()) : 0),
    },
    netPay: {
      type: mongoose.Schema.Types.Decimal128,
      default: () => toDecimal128(0),
      get: (v) => (v ? Number(v.toString()) : 0),
    },
  },
  { _id: false }
);

const payrollSchema = new mongoose.Schema(
  {
    companyId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Company',
      required: true,
      index: true,
    },
    payrollNumber: { type: String, required: true },
    month: { type: Number, required: true, min: 1, max: 12 },
    year: { type: Number, required: true },
    periodStart: { type: Date },
    periodEnd: { type: Date },
    items: { type: [payrollItemSchema], default: [] },
    totalGross: {
      type: mongoose.Schema.Types.Decimal128,
      default: () => toDecimal128(0),
      get: (v) => (v ? Number(v.toString()) : 0),
    },
    totalDeductions: {
      type: mongoose.Schema.Types.Decimal128,
      default: () => toDecimal128(0),
      get: (v) => (v ? Number(v.toString()) : 0),
    },
    totalNet: {
      type: mongoose.Schema.Types.Decimal128,
      default: () => toDecimal128(0),
      get: (v) => (v ? Number(v.toString()) : 0),
    },
    status: { type: String, enum: ['draft', 'approved', 'paid'], default: 'draft' },
    processedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    paidAt: { type: Date },
    journalEntryId: { type: mongoose.Schema.Types.ObjectId, ref: 'JournalEntry' },
  },
  { timestamps: true, toJSON: { getters: true }, toObject: { getters: true } }
);

payrollSchema.index({ companyId: 1, payrollNumber: 1 }, { unique: true });
payrollSchema.index({ companyId: 1, year: 1, month: 1 });

module.exports = mongoose.model('Payroll', payrollSchema);
