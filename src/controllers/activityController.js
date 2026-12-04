const asyncHandler = require('../utils/asyncHandler');
const { ApiResponse, sendPaginated } = require('../utils/ApiResponse');
const { ActivityLog } = require('../models');

const list = asyncHandler(async (req, res) => {
  const { page = 1, limit = 20, module, action, userId, q, startDate, endDate } = req.query;
  const filter = { companyId: req.companyId };
  if (module) filter.module = module;
  if (action) filter.action = action;
  if (userId) filter.userId = userId;
  if (startDate || endDate) {
    filter.createdAt = {};
    if (startDate) filter.createdAt.$gte = new Date(startDate);
    if (endDate) filter.createdAt.$lte = new Date(endDate);
  }
  if (q) {
    const regex = new RegExp(q, 'i');
    filter.$or = [{ description: regex }, { userName: regex }, { module: regex }];
  }

  const pageNum = Math.max(1, parseInt(page, 10) || 1);
  const limitNum = Math.min(200, Math.max(1, parseInt(limit, 10) || 20));

  const [items, total] = await Promise.all([
    ActivityLog.find(filter)
      .sort({ createdAt: -1 })
      .skip((pageNum - 1) * limitNum)
      .limit(limitNum)
      .lean(),
    ActivityLog.countDocuments(filter),
  ]);

  return sendPaginated(res, { items, page: pageNum, limit: limitNum, total });
});

module.exports = { list };
