const asyncHandler = require('../utils/asyncHandler');
const ApiError = require('../utils/ApiError');
const { ApiResponse } = require('../utils/ApiResponse');
const { PlatformUser } = require('../models');
const { signPlatformToken } = require('../middleware/platformAuth');

function toPublic(user) {
  const obj = user.toObject ? user.toObject() : { ...user };
  delete obj.password;
  return obj;
}

const login = asyncHandler(async (req, res) => {
  const { email, password } = req.body;
  const user = await PlatformUser.findOne({ email: String(email || '').toLowerCase().trim() }).select('+password');
  if (!user) throw ApiError.unauthorized('Invalid email or password');
  if (user.status !== 'active') throw ApiError.forbidden('Account is not active');
  const valid = await user.comparePassword(password);
  if (!valid) throw ApiError.unauthorized('Invalid email or password');
  user.lastLoginAt = new Date();
  await user.save({ validateBeforeSave: false });
  const token = signPlatformToken(user);
  return ApiResponse.ok(res, { token, user: toPublic(user) });
});

const me = asyncHandler(async (req, res) => {
  return ApiResponse.ok(res, { user: toPublic(req.platformUser) });
});

const changePassword = asyncHandler(async (req, res) => {
  const { currentPassword, newPassword } = req.body;
  const user = await PlatformUser.findById(req.platformUser._id).select('+password');
  if (!user) throw ApiError.notFound('User not found');
  const valid = await user.comparePassword(currentPassword);
  if (!valid) throw ApiError.badRequest('Current password is incorrect');
  if (!newPassword || String(newPassword).length < 6) throw ApiError.badRequest('New password must be at least 6 characters');
  user.password = newPassword;
  await user.save();
  return ApiResponse.ok(res, null, null, 'Password updated');
});

module.exports = { login, me, changePassword };