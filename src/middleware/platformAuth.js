const jwt = require('jsonwebtoken');
const config = require('../config/env');
const ApiError = require('../utils/ApiError');
const asyncHandler = require('../utils/asyncHandler');
const { PlatformUser } = require('../models');

const signPlatformToken = (user) =>
  jwt.sign(
    { sub: user._id.toString(), scope: 'platform', role: user.role },
    config.jwtSecret,
    { expiresIn: config.jwtExpiresIn }
  );

const authenticatePlatform = asyncHandler(async (req, res, next) => {
  const header = req.headers.authorization || '';
  const token = header.startsWith('Bearer ') ? header.slice(7) : null;
  if (!token) throw ApiError.unauthorized('Authentication required');
  let payload;
  try {
    payload = jwt.verify(token, config.jwtSecret);
  } catch {
    throw ApiError.unauthorized('Invalid or expired token');
  }
  if (payload.scope !== 'platform') throw ApiError.forbidden('Platform access required');
  const user = await PlatformUser.findById(payload.sub);
  if (!user) throw ApiError.unauthorized('User no longer exists');
  if (user.status !== 'active') throw ApiError.forbidden('Account is not active');
  req.platformUser = user;
  next();
});

const requireSuperAdmin = (req, res, next) => {
  if (!req.platformUser || req.platformUser.role !== 'super_admin') {
    return next(ApiError.forbidden('Super admin access required'));
  }
  return next();
};

module.exports = { authenticatePlatform, requireSuperAdmin, signPlatformToken };