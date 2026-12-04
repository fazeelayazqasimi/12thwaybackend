const asyncHandler = require('../utils/asyncHandler');
const ApiError = require('../utils/ApiError');
const { ApiResponse } = require('../utils/ApiResponse');
const { User, Company } = require('../models');
const { signToken, permissionsForUser } = require('../middleware/auth');
const { companyAccessReason, normalizeCompanyStatus } = require('../utils/companyAccess');

function toPublicUser(user) {
  const obj = user.toObject ? user.toObject() : { ...user };
  delete obj.password;
  const { all, set } = permissionsForUser(user);
  obj.permissions = all ? ['*'] : Array.from(set);
  return obj;
}

// Public company registration is disabled. Companies are provisioned by Super Admin.

const login = asyncHandler(async (req, res) => {
  const { email, password } = req.body;

  const user = await User.findOne({ email: String(email).toLowerCase() })
    .select('+password')
    .populate('roleId');

  if (!user) throw ApiError.unauthorized('Invalid email or password');
  if (user.status !== 'active') throw ApiError.forbidden('Account is not active');

  const valid = await user.comparePassword(password);
  if (!valid) throw ApiError.unauthorized('Invalid email or password');

  const company = await Company.findById(user.companyId);
  if (!company) throw ApiError.forbidden('Company not found');
  normalizeCompanyStatus(company);
  const accessReason = companyAccessReason(company);
  if (accessReason) {
    if (company.isModified('status')) await company.save({ validateBeforeSave: false });
    throw ApiError.forbidden(accessReason);
  }
  if (company.isModified('status')) await company.save({ validateBeforeSave: false });

  user.lastLoginAt = new Date();
  await user.save({ validateBeforeSave: false });

  const token = signToken(user);
  return ApiResponse.ok(res, {
    token,
    user: toPublicUser(user),
    company,
  });
});

const me = asyncHandler(async (req, res) => {
  const user = await User.findById(req.user._id).populate('roleId');
  return ApiResponse.ok(res, {
    user: toPublicUser(user),
    company: req.company,
  });
});

const updateProfile = asyncHandler(async (req, res) => {
  const allowed = ['name', 'phone', 'designation', 'avatar'];
  for (const field of allowed) {
    if (req.body[field] !== undefined) req.user[field] = req.body[field];
  }
  await req.user.save();
  const user = await User.findById(req.user._id).populate('roleId');
  return ApiResponse.ok(res, toPublicUser(user));
});

const changePassword = asyncHandler(async (req, res) => {
  const { currentPassword, newPassword } = req.body;
  const user = await User.findById(req.user._id).select('+password');
  const valid = await user.comparePassword(currentPassword);
  if (!valid) throw ApiError.badRequest('Current password is incorrect');
  user.password = newPassword;
  await user.save();
  return ApiResponse.ok(res, null, null, 'Password updated');
});

module.exports = { login, me, updateProfile, changePassword };
