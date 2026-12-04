const mongoose = require('mongoose');

const accountHeadSchema = new mongoose.Schema(
  {
    companyId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Company',
      required: true,
      index: true,
    },
    name: { type: String, required: true, trim: true },
    code: { type: String, trim: true },
    parentId: { type: mongoose.Schema.Types.ObjectId, ref: 'AccountHead', default: null },
    description: { type: String },
    isActive: { type: Boolean, default: true },
    sortOrder: { type: Number, default: 0 },
  },
  { timestamps: true, toJSON: { getters: true }, toObject: { getters: true } }
);

accountHeadSchema.index({ companyId: 1, parentId: 1 });
accountHeadSchema.index({ companyId: 1, name: 1 });

module.exports = mongoose.model('AccountHead', accountHeadSchema);
