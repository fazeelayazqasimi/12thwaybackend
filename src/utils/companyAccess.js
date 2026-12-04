function isCompanyExpired(company, at = new Date()) {
  return Boolean(company?.validUntil && new Date(company.validUntil).getTime() < at.getTime());
}

function companyAccessReason(company, at = new Date()) {
  if (!company) return 'Company not found';
  if (company.status === 'suspended') return 'Company is suspended. Contact administrator.';
  if (company.status === 'inactive' || company.isActive === false) return 'Company is inactive. Contact administrator.';
  if (isCompanyExpired(company, at)) return 'Company subscription has expired. Contact administrator.';
  if (company.status && company.status !== 'active' && company.status !== 'expired') return 'Company access is unavailable.';
  return null;
}

function isCompanyAccessible(company, at = new Date()) {
  return !companyAccessReason(company, at);
}

function normalizeCompanyStatus(company, at = new Date()) {
  if (!company) return company;
  if (company.status === 'suspended' || company.status === 'inactive' || company.isActive === false) return company;
  if (isCompanyExpired(company, at) && company.status !== 'expired') company.status = 'expired';
  if (!isCompanyExpired(company, at) && company.status === 'expired' && company.isActive !== false) company.status = 'active';
  return company;
}

module.exports = { isCompanyExpired, companyAccessReason, isCompanyAccessible, normalizeCompanyStatus };
