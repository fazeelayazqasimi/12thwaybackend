const mongoose = require('mongoose');
const { TASK_STATUS, PRIORITY } = require('../config/constants');

const taskSchema = new mongoose.Schema(
  {
    companyId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Company',
      required: true,
      index: true,
    },
    projectId: { type: mongoose.Schema.Types.ObjectId, ref: 'Project', index: true },
    title: { type: String, required: true, trim: true },
    description: { type: String },
    status: { type: String, enum: TASK_STATUS, default: 'todo' },
    priority: { type: String, enum: PRIORITY, default: 'medium' },
    assignedTo: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    dueDate: { type: Date },
    estimatedHours: { type: Number, default: 0, min: 0 },
    actualHours: { type: Number, default: 0, min: 0 },
    tags: { type: [String], default: [] },
    completedAt: { type: Date },
  },
  { timestamps: true }
);

taskSchema.index({ companyId: 1, status: 1 });
taskSchema.index({ companyId: 1, dueDate: 1 });

module.exports = mongoose.model('Task', taskSchema);
