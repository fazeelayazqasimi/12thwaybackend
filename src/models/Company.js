const mongoose = require('mongoose');

const addressSchema = new mongoose.Schema(
  {
    line1: String,
    line2: String,
    city: String,
    state: String,
    country: { type: String, default: 'Pakistan' },
    postalCode: String,
  },
  { _id: false }
);

const companySchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true },
    legalName: { type: String, trim: true },
    slug: { type: String, required: true, unique: true, lowercase: true, trim: true },
    email: { type: String, lowercase: true, trim: true },
    phone: { type: String, trim: true },
    website: { type: String, trim: true },
    taxId: { type: String, trim: true },
    registrationNumber: { type: String, trim: true },
    address: addressSchema,
    logo: { type: String },
    currency: { type: String, default: 'PKR', uppercase: true },
    fiscalYearStartMonth: { type: Number, default: 1, min: 1, max: 12 },
    brandColor: { type: String, default: '#800000' },
    industryType: {
      type: String,
      enum: ['Food', 'Clothing/Fashion', 'Software House', 'Digital Marketing', 'Construction', 'Manufacturing', 'Medical/Pharmacy', 'Education', 'Logistics', 'Real Estate', 'Steel Mills', 'Other'],
      default: 'Other',
    },
    status: {
      type: String,
      enum: ['active', 'inactive', 'suspended', 'expired'],
      default: 'active',
    },
    validUntil: { type: Date, default: null, index: true },
    activatedAt: { type: Date, default: null },
    suspendedAt: { type: Date, default: null },
    ownerId: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    isActive: { type: Boolean, default: true },
    features: { type: [String], default: undefined },
    settings: { type: mongoose.Schema.Types.Mixed, default: {} },
  },
  { timestamps: true }
);

companySchema.index({ status: 1 });

companySchema.methods.isExpired = function isExpired(at = new Date()) {
  return Boolean(this.validUntil && new Date(this.validUntil).getTime() < at.getTime());
};

companySchema.methods.isAccessible = function isAccessible(at = new Date()) {
  if (this.status === 'suspended' || this.status === 'inactive') return false;
  if (this.isActive === false) return false;
  if (this.isExpired(at)) return false;
  return this.status === 'active' || !this.status;
};

module.exports = mongoose.model('Company', companySchema);
