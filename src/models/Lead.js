const mongoose = require('mongoose');
const { LEAD_STATUS } = require('../config/constants');
const { toDecimal128 } = require('../utils/money');

const leadSchema = new mongoose.Schema(
  {
    companyId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Company',
      required: true,
      index: true,
    },
    name: { type: String, required: true, trim: true },
    companyName: { type: String, trim: true },
    email: { type: String, lowercase: true, trim: true },
    phone: { type: String, trim: true },
    source: {
      type: String,
      enum: ['website', 'referral', 'cold_call', 'social_media', 'email', 'event', 'other'],
      default: 'other',
    },
    status: { type: String, enum: LEAD_STATUS, default: 'new' },
    value: {
      type: mongoose.Schema.Types.Decimal128,
      default: () => toDecimal128(0),
      get: (v) => (v ? Number(v.toString()) : 0),
    },
    probability: { type: Number, default: 0, min: 0, max: 100 },
    assignedTo: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    expectedCloseDate: { type: Date },
    notes: { type: String },
    convertedClientId: { type: mongoose.Schema.Types.ObjectId, ref: 'Client' },
  },
  { timestamps: true, toJSON: { getters: true }, toObject: { getters: true } }
);

leadSchema.index({ companyId: 1, status: 1 });

module.exports = mongoose.model('Lead', leadSchema);
