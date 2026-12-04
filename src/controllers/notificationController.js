const asyncHandler = require('../utils/asyncHandler');
const ApiError = require('../utils/ApiError');
const { ApiResponse, sendPaginated } = require('../utils/ApiResponse');
const { Notification } = require('../models');

const list = asyncHandler(async (req, res) => {
  const { page = 1, limit = 20, unread } = req.query;
  const filter = {
    companyId: req.companyId,
    $or: [{ userId: req.user._id }, { userId: null }],
  };
  if (unread === 'true') filter.isRead = false;

  const pageNum = Math.max(1, parseInt(page, 10) || 1);
  const limitNum = Math.min(100, Math.max(1, parseInt(limit, 10) || 20));

  const [items, total, unreadCount] = await Promise.all([
    Notification.find(filter)
      .sort({ createdAt: -1 })
      .skip((pageNum - 1) * limitNum)
      .limit(limitNum)
      .lean(),
    Notification.countDocuments(filter),
    Notification.countDocuments({
      companyId: req.companyId,
      $or: [{ userId: req.user._id }, { userId: null }],
      isRead: false,
    }),
  ]);

  return sendPaginated(res, { items, page: pageNum, limit: limitNum, total, unreadCount });
});

const markRead = asyncHandler(async (req, res) => {
  const notification = await Notification.findOneAndUpdate(
    { _id: req.params.id, companyId: req.companyId },
    { $set: { isRead: true, readAt: new Date() } },
    { new: true }
  );
  if (!notification) throw ApiError.notFound('Notification not found');
  return ApiResponse.ok(res, notification);
});

const markAllRead = asyncHandler(async (req, res) => {
  await Notification.updateMany(
    { companyId: req.companyId, $or: [{ userId: req.user._id }, { userId: null }], isRead: false },
    { $set: { isRead: true, readAt: new Date() } }
  );
  return ApiResponse.ok(res, null, null, 'All notifications marked read');
});

const create = asyncHandler(async (req, res) => {
  const { userId, title, message, type, module, link } = req.body;
  const notification = await Notification.create({
    companyId: req.companyId,
    userId,
    title,
    message,
    type,
    module,
    link,
  });
  return ApiResponse.created(res, notification);
});

const remove = asyncHandler(async (req, res) => {
  const notification = await Notification.findOneAndDelete({ _id: req.params.id, companyId: req.companyId });
  if (!notification) throw ApiError.notFound('Notification not found');
  return ApiResponse.ok(res, { id: notification._id }, null, 'Deleted');
});

module.exports = { list, markRead, markAllRead, create, remove };
