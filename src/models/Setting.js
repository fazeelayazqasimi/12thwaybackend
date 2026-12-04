const mongoose = require('mongoose');

const settingSchema = new mongoose.Schema(
  {
    companyId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Company',
      default: null,
      index: true,
    },
    key: { type: String, required: true, trim: true },
    value: { type: mongoose.Schema.Types.Mixed },
    group: { type: String, default: 'general' },
    description: { type: String },
    isSystem: { type: Boolean, default: false },
  },
  { timestamps: true }
);

settingSchema.index({ companyId: 1, key: 1 }, { unique: true });

module.exports = mongoose.model('Setting', settingSchema);
