const mongoose = require('mongoose');
const { PROJECT_STATUS, PRIORITY } = require('../config/constants');
const { toDecimal128 } = require('../utils/money');

const projectSchema = new mongoose.Schema(
  {
    companyId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Company',
      required: true,
      index: true,
    },
    name: { type: String, required: true, trim: true },
    code: { type: String, trim: true },
    clientId: { type: mongoose.Schema.Types.ObjectId, ref: 'Client' },
    serviceId: { type: mongoose.Schema.Types.ObjectId, ref: 'Service' },
    description: { type: String },
    status: { type: String, enum: PROJECT_STATUS, default: 'planning' },
    priority: { type: String, enum: PRIORITY, default: 'medium' },
    budget: {
      type: mongoose.Schema.Types.Decimal128,
      default: () => toDecimal128(0),
      get: (v) => (v ? Number(v.toString()) : 0),
    },
    startDate: { type: Date },
    endDate: { type: Date },
    progress: { type: Number, default: 0, min: 0, max: 100 },
    managerId: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    members: [{ type: mongoose.Schema.Types.ObjectId, ref: 'User' }],
    notes: { type: String },
  },
  { timestamps: true, toJSON: { getters: true }, toObject: { getters: true } }
);

projectSchema.index({ companyId: 1, status: 1 });
projectSchema.index({ companyId: 1, code: 1 }, { sparse: true });

module.exports = mongoose.model('Project', projectSchema);
