const mongoose = require('mongoose');
const { toDecimal128 } = require('../utils/money');

const milestoneSchema = new mongoose.Schema(
  {
    companyId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Company',
      required: true,
      index: true,
    },
    projectId: { type: mongoose.Schema.Types.ObjectId, ref: 'Project', required: true, index: true },
    title: { type: String, required: true, trim: true },
    description: { type: String },
    dueDate: { type: Date },
    amount: {
      type: mongoose.Schema.Types.Decimal128,
      default: () => toDecimal128(0),
      get: (v) => (v ? Number(v.toString()) : 0),
    },
    status: { type: String, enum: ['pending', 'completed'], default: 'pending' },
    completedAt: { type: Date },
  },
  { timestamps: true, toJSON: { getters: true }, toObject: { getters: true } }
);

milestoneSchema.index({ companyId: 1, projectId: 1 });

module.exports = mongoose.model('Milestone', milestoneSchema);
