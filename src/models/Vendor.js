const mongoose = require('mongoose');
const { VENDOR_STATUS } = require('../config/constants');
const { toDecimal128 } = require('../utils/money');

const vendorSchema = new mongoose.Schema(
  {
    companyId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Company',
      required: true,
      index: true,
    },
    name: { type: String, required: true, trim: true },
    contactPerson: { type: String, trim: true },
    email: { type: String, lowercase: true, trim: true },
    phone: { type: String, trim: true },
    address: { type: String },
    category: { type: String, trim: true },
    taxId: { type: String, trim: true },
    status: { type: String, enum: VENDOR_STATUS, default: 'active' },
    payableBalance: {
      type: mongoose.Schema.Types.Decimal128,
      default: () => toDecimal128(0),
      get: (v) => (v ? Number(v.toString()) : 0),
    },
    notes: { type: String },
  },
  { timestamps: true, toJSON: { getters: true }, toObject: { getters: true } }
);

vendorSchema.index({ companyId: 1, name: 1 });

module.exports = mongoose.model('Vendor', vendorSchema);
