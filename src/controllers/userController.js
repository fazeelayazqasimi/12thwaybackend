const asyncHandler = require('../utils/asyncHandler');
const ApiError = require('../utils/ApiError');
const { ApiResponse, sendPaginated } = require('../utils/ApiResponse');
const { User, Role } = require('../models');
const { permissionsForUser } = require('../middleware/auth');
const { logActivity } = require('../services/auditService');

function serialize(user) {
  const obj = user.toObject ? user.toObject() : { ...user };
  delete obj.password;
  const { all, set } = permissionsForUser(user);
  obj.permissions = all ? ['*'] : Array.from(set);
  return obj;
}

const list = asyncHandler(async (req, res) => {
  const { q, status, roleId, page = 1, limit = 20 } = req.query;
  const filter = { companyId: req.companyId };
  if (status) filter.status = status;
  if (roleId) filter.roleId = roleId;
  if (q) {
    const regex = new RegExp(q, 'i');
    filter.$or = [{ name: regex }, { email: regex }, { designation: regex }];
  }
  const pageNum = Math.max(1, parseInt(page, 10) || 1);
  const limitNum = Math.min(200, Math.max(1, parseInt(limit, 10) || 20));

  const [items, total] = await Promise.all([
    User.find(filter)
      .populate('roleId')
      .sort({ createdAt: -1 })
      .skip((pageNum - 1) * limitNum)
      .limit(limitNum),
    User.countDocuments(filter),
  ]);

  return sendPaginated(res, {
    items: items.map(serialize),
    page: pageNum,
    limit: limitNum,
    total,
  });
});

const getOne = asyncHandler(async (req, res) => {
  const user = await User.findOne({ _id: req.params.id, companyId: req.companyId }).populate('roleId');
  if (!user) throw ApiError.notFound('User not found');
  return ApiResponse.ok(res, serialize(user));
});

const create = asyncHandler(async (req, res) => {
  const { name, email, password, roleId, phone, designation, status, permissionOverrides } = req.body;
  const existing = await User.findOne({ companyId: req.companyId, email: String(email).toLowerCase() });
  if (existing) throw ApiError.conflict('A user with this email already exists');

  if (roleId) {
    const role = await Role.findOne({ _id: roleId, companyId: req.companyId });
    if (!role) throw ApiError.badRequest('Invalid role');
  }

  const user = await User.create({
    companyId: req.companyId,
    name,
    email,
    password,
    roleId,
    phone,
    designation,
    status: status || 'active',
    permissionOverrides: permissionOverrides || [],
  });

  await logActivity(req, { action: 'create', module: 'users', entityType: 'User', entityId: user._id, description: `Created user ${user.name}` });
  const populated = await User.findById(user._id).populate('roleId');
  return ApiResponse.created(res, serialize(populated));
});

const update = asyncHandler(async (req, res) => {
  const user = await User.findOne({ _id: req.params.id, companyId: req.companyId });
  if (!user) throw ApiError.notFound('User not found');

  const editable = ['name', 'roleId', 'phone', 'designation', 'status', 'permissionOverrides', 'avatar'];
  for (const field of editable) {
    if (req.body[field] !== undefined) user[field] = req.body[field];
  }
  if (req.body.email && req.body.email !== user.email) {
    const existing = await User.findOne({ companyId: req.companyId, email: String(req.body.email).toLowerCase() });
    if (existing) throw ApiError.conflict('A user with this email already exists');
    user.email = req.body.email;
  }
  if (req.body.password) user.password = req.body.password;
  if (user.isOwner && req.body.status === 'inactive') {
    throw ApiError.badRequest('The owner account cannot be deactivated');
  }

  await user.save();
  const populated = await User.findById(user._id).populate('roleId');
  return ApiResponse.ok(res, serialize(populated));
});

const remove = asyncHandler(async (req, res) => {
  if (String(req.params.id) === String(req.user._id)) {
    throw ApiError.badRequest('You cannot delete your own account');
  }
  const user = await User.findOne({ _id: req.params.id, companyId: req.companyId });
  if (!user) throw ApiError.notFound('User not found');
  if (user.isOwner) throw ApiError.badRequest('The owner account cannot be deleted');
  await user.deleteOne();
  await logActivity(req, { action: 'delete', module: 'users', entityType: 'User', entityId: user._id, description: `Deleted user ${user.name}` });
  return ApiResponse.ok(res, { id: user._id }, null, 'Deleted');
});

const bulkRemove = asyncHandler(async (req, res) => {
  const ids = Array.isArray(req.body?.ids) ? req.body.ids.filter(Boolean) : [];
  if (!ids.length) throw ApiError.badRequest('ids are required');
  if (ids.some((id) => String(id) === String(req.user._id))) {
    throw ApiError.badRequest('You cannot delete your own account');
  }
  const users = await User.find({ _id: { $in: ids }, companyId: req.companyId }).select('_id name isOwner');
  if (users.some((u) => u.isOwner)) throw ApiError.badRequest('The owner account cannot be deleted');
  const allowedIds = users.map((u) => u._id);
  if (!allowedIds.length) return ApiResponse.ok(res, { deleted: 0 });
  const result = await User.deleteMany({ _id: { $in: allowedIds }, companyId: req.companyId });
  await logActivity(req, { action: 'bulk_delete', module: 'users', entityType: 'User', description: `Bulk deleted ${result.deletedCount} users` });
  return ApiResponse.ok(res, { deleted: result.deletedCount || 0 });
});

module.exports = { list, getOne, create, update, remove, bulkRemove };
