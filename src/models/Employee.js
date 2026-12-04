const mongoose = require('mongoose');
const { EMPLOYEE_STATUS } = require('../config/constants');
const { toDecimal128 } = require('../utils/money');

const employeeSchema = new mongoose.Schema(
  {
    companyId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Company',
      required: true,
      index: true,
    },
    employeeNumber: { type: String, required: true, trim: true },
    firstName: { type: String, required: true, trim: true },
    lastName: { type: String, required: true, trim: true },
    email: { type: String, lowercase: true, trim: true },
    phone: { type: String, trim: true },
    position: { type: String, trim: true },
    department: { type: String, trim: true },
    salary: {
      type: mongoose.Schema.Types.Decimal128,
      default: () => toDecimal128(0),
      get: (v) => (v ? Number(v.toString()) : 0),
    },
    payFrequency: {
      type: String,
      enum: ['monthly', 'biweekly', 'weekly'],
      default: 'monthly',
    },
    hireDate: { type: Date, default: Date.now },
    status: { type: String, enum: EMPLOYEE_STATUS, default: 'active' },
    bankAccount: { type: String },
    address: { type: String },
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    notes: { type: String },
  },
  { timestamps: true, toJSON: { getters: true }, toObject: { getters: true } }
);

employeeSchema.index({ companyId: 1, employeeNumber: 1 }, { unique: true });
employeeSchema.index({ companyId: 1, status: 1 });

employeeSchema.virtual('fullName').get(function fullName() {
  return `${this.firstName} ${this.lastName}`.trim();
});

module.exports = mongoose.model('Employee', employeeSchema);
