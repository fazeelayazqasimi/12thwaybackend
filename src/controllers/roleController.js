const asyncHandler = require('../utils/asyncHandler');
const ApiError = require('../utils/ApiError');
const { ApiResponse } = require('../utils/ApiResponse');
const { Role, User } = require('../models');
const permissionService = require('../services/permissionService');
const { logActivity } = require('../services/auditService');

const list = asyncHandler(async (req, res) => {
  const roles = await Role.find({ companyId: req.companyId }).sort({ level: -1, name: 1 }).lean();
  const counts = await User.aggregate([
    { $match: { companyId: req.company._id } },
    { $group: { _id: '$roleId', count: { $sum: 1 } } },
  ]);
  const countMap = new Map(counts.map((c) => [String(c._id), c.count]));
  const items = roles.map((r) => ({ ...r, userCount: countMap.get(String(r._id)) || 0 }));
  return ApiResponse.ok(res, items);
});

const getOne = asyncHandler(async (req, res) => {
  const role = await Role.findOne({ _id: req.params.id, companyId: req.companyId });
  if (!role) throw ApiError.notFound('Role not found');
  return ApiResponse.ok(res, role);
});

const create = asyncHandler(async (req, res) => {
  const { name, description, permissions, level } = req.body;
  const existing = await Role.findOne({ companyId: req.companyId, name });
  if (existing) throw ApiError.conflict('A role with this name already exists');
  const role = await Role.create({
    companyId: req.companyId,
    name,
    description,
    permissions: permissions || [],
    level: level ?? 10,
  });
  await logActivity(req, { action: 'create', module: 'roles', entityType: 'Role', entityId: role._id, description: `Created role ${role.name}` });
  return ApiResponse.created(res, role);
});

const update = asyncHandler(async (req, res) => {
  const role = await Role.findOne({ _id: req.params.id, companyId: req.companyId });
  if (!role) throw ApiError.notFound('Role not found');
  if (role.isSystem && role.name === 'Owner' && req.body.permissions) {
    throw ApiError.badRequest('Owner permissions cannot be modified');
  }
  const editable = ['name', 'description', 'permissions', 'level'];
  for (const field of editable) {
    if (req.body[field] !== undefined) role[field] = req.body[field];
  }
  await role.save();
  return ApiResponse.ok(res, role);
});

const remove = asyncHandler(async (req, res) => {
  const role = await Role.findOne({ _id: req.params.id, companyId: req.companyId });
  if (!role) throw ApiError.notFound('Role not found');
  if (role.isSystem) throw ApiError.badRequest('System roles cannot be deleted');
  const users = await User.countDocuments({ companyId: req.companyId, roleId: role._id });
  if (users > 0) throw ApiError.badRequest('Cannot delete a role that is assigned to users');
  await role.deleteOne();
  return ApiResponse.ok(res, { id: role._id }, null, 'Deleted');
});

const permissions = asyncHandler(async (req, res) => {
  const data = await permissionService.listGrouped();
  return ApiResponse.ok(res, data);
});

module.exports = { list, getOne, create, update, remove, permissions };
