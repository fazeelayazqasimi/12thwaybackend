const mongoose = require('mongoose');
const { PERMISSION_MODULES, PERMISSION_ACTIONS } = require('../config/constants');

const permissionSchema = new mongoose.Schema(
  {
    key: { type: String, required: true, unique: true },
    module: { type: String, required: true, enum: PERMISSION_MODULES },
    action: { type: String, required: true, enum: PERMISSION_ACTIONS },
    description: { type: String },
    isSystem: { type: Boolean, default: true },
  },
  { timestamps: true }
);

permissionSchema.index({ module: 1, action: 1 });

module.exports = mongoose.model('Permission', permissionSchema);
