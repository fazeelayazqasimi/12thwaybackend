const mongoose = require('mongoose');

const documentSchema = new mongoose.Schema(
  {
    companyId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Company',
      required: true,
      index: true,
    },
    name: { type: String, required: true, trim: true },
    type: { type: String, trim: true },
    fileUrl: { type: String },
    mimeType: { type: String },
    size: { type: Number, default: 0 },
    relatedModel: { type: String },
    relatedId: { type: mongoose.Schema.Types.ObjectId },
    tags: { type: [String], default: [] },
    visibility: { type: String, enum: ['private', 'company'], default: 'company' },
    uploadedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    notes: { type: String },
  },
  { timestamps: true }
);

documentSchema.index({ companyId: 1, relatedModel: 1, relatedId: 1 });

module.exports = mongoose.model('Document', documentSchema);
