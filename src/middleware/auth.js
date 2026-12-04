const jwt = require('jsonwebtoken');
const config = require('../config/env');
const ApiError = require('../utils/ApiError');
const asyncHandler = require('../utils/asyncHandler');
const { User, Role, Company } = require('../models');
const { companyAccessReason, normalizeCompanyStatus } = require('../utils/companyAccess');
const { MODULE_FEATURE, featureEnabled } = require('../config/features');

const signToken = (user) =>
  jwt.sign(
    { sub: user._id.toString(), companyId: user.companyId.toString(), roleId: user.roleId?.toString() },
    config.jwtSecret,
    { expiresIn: config.jwtExpiresIn }
  );

const authenticate = asyncHandler(async (req, res, next) => {
  let token;
  const header = req.headers.authorization || '';
  if (header.startsWith('Bearer ')) token = header.slice(7);

  if (!token) {
    throw ApiError.unauthorized('Authentication required');
  }

  let payload;
  try {
    payload = jwt.verify(token, config.jwtSecret);
  } catch (err) {
    throw ApiError.unauthorized('Invalid or expired token');
  }

  const user = await User.findById(payload.sub).populate('roleId').select('+password');
  if (!user) throw ApiError.unauthorized('User no longer exists');
  if (user.status !== 'active') throw ApiError.forbidden('Account is not active');

  const company = await Company.findById(user.companyId);
  if (!company) throw ApiError.forbidden('Company not found');
  normalizeCompanyStatus(company);
  const accessReason = companyAccessReason(company);
  if (accessReason) {
    if (company.isModified('status')) await company.save({ validateBeforeSave: false });
    throw ApiError.forbidden(accessReason);
  }
  if (company.isModified('status')) await company.save({ validateBeforeSave: false });

  // Enforce that the token company matches the user's assigned company.
  if (payload.companyId !== user.companyId.toString()) {
    throw ApiError.forbidden('Token company does not match user company');
  }

  req.user = user;
  req.company = company;
  req.companyId = user.companyId.toString();
  return next();
});

function permissionsForUser(user) {
  const base = user.roleId?.permissions || [];
  const overrides = user.permissionOverrides || [];
  const perms = new Set([...base, ...overrides]);
  if (user.isOwner || perms.has('*')) return { all: true, set: perms };
  return { all: false, set: perms };
}

function authorize(...required) {
  return (req, res, next) => {
    if (!req.user) return next(ApiError.unauthorized());

    const featureAllowed = required.filter((key) => {
      const [module] = key.split(':');
      return featureEnabled(req.company, MODULE_FEATURE[module]);
    });
    if (featureAllowed.length === 0) {
      return next(ApiError.forbidden('This feature is not enabled for your company'));
    }

    const { all, set } = permissionsForUser(req.user);
    if (all) return next();

    const allowed = featureAllowed.some((key) => {
      const [module] = key.split(':');
      return set.has(key) || set.has(`${module}:manage`) || set.has('*');
    });

    if (!allowed) {
      return next(ApiError.forbidden('You do not have permission to perform this action'));
    }
    return next();
  };
}

module.exports = { authenticate, authorize, signToken, permissionsForUser };
