const mongoose = require('mongoose');

const itemTypeSchema = new mongoose.Schema(
  {
    companyId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Company',
      required: true,
      index: true,
    },
    name: { type: String, required: true, trim: true },
    parentId: { type: mongoose.Schema.Types.ObjectId, ref: 'ItemType', default: null },
    isActive: { type: Boolean, default: true },
  },
  { timestamps: true, toJSON: { getters: true }, toObject: { getters: true } }
);

itemTypeSchema.index({ companyId: 1, parentId: 1 });
itemTypeSchema.index({ companyId: 1, name: 1 });

module.exports = mongoose.model('ItemType', itemTypeSchema);
