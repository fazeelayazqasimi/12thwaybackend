const ApiError = require('../utils/ApiError');

/**
 * Guarantees every request is scoped to the authenticated user's company and
 * strips any client supplied companyId so cross-tenant writes are impossible.
 */
function scopeToCompany(req, res, next) {
  if (!req.user || !req.companyId) {
    return next(ApiError.unauthorized());
  }
  req.companyId = req.user.companyId.toString();

  if (req.body && typeof req.body === 'object') {
    req.body.companyId = req.companyId;
  }
  if (req.query) {
    req.query.companyId = req.companyId;
  }
  return next();
}

function assertCompanyAccess(user, companyId) {
  if (!companyId) throw ApiError.badRequest('companyId is required');
  if (!user) throw ApiError.unauthorized();
  if (user.companyId.toString() !== companyId.toString()) {
    throw ApiError.forbidden('You do not have access to this company');
  }
  return true;
}

function companyFilter(req, extra = {}) {
  return { companyId: req.companyId, ...extra };
}

module.exports = { scopeToCompany, assertCompanyAccess, companyFilter };
