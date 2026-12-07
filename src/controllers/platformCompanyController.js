const asyncHandler = require('../utils/asyncHandler');
const ApiError = require('../utils/ApiError');
const { ApiResponse } = require('../utils/ApiResponse');
const { Company, User } = require('../models');
const { provisionCompany, normalizeValidUntil } = require('../services/provisioningService');
const { normalizeFeatures } = require('../config/features');
const { companyAccessReason, isCompanyExpired, normalizeCompanyStatus } = require('../utils/companyAccess');
const { normalizeDocumentConfig } = require('../utils/documentCustomFields');
const { normalizeSidebarLayout } = require('../utils/sidebarLayout');
const { defaultDocumentConfig, INDUSTRY_TYPES } = require('../config/documentFieldPresets');

function daysBetween(from, to) {
  const ms = to.getTime() - from.getTime();
  return Math.floor(ms / (24 * 60 * 60 * 1000));
}

function usageMeta(lastLoginAt, now = new Date()) {
  if (!lastLoginAt) return { usageStatus: 'never', daysSinceLogin: null };
  const last = new Date(lastLoginAt);
  const daysSinceLogin = Math.max(0, daysBetween(last, now));
  let usageStatus = 'inactive';
  if (daysSinceLogin <= 1) usageStatus = 'active_today';
  else if (daysSinceLogin <= 7) usageStatus = 'active_recently';
  return { usageStatus, daysSinceLogin, lastLoginAt: last };
}

function toCompanyDto(company, owner = null, userCount = 0, activity = null) {
  normalizeCompanyStatus(company);
  const expired = isCompanyExpired(company);
  const accessReason = companyAccessReason(company);
  const obj = company.toObject ? company.toObject() : { ...company };
  const settings = obj.settings && typeof obj.settings === 'object' ? { ...obj.settings } : {};
  if (!settings.documentConfig) settings.documentConfig = defaultDocumentConfig(obj.industryType || 'Other');
  if (!settings.sidebarLayout) settings.sidebarLayout = normalizeSidebarLayout(null);
  obj.settings = settings;
  const now = new Date();
  const usage = usageMeta(activity?.lastLoginAt, now);
  const validUntil = obj.validUntil ? new Date(obj.validUntil) : null;
  const daysUntilExpiry = validUntil ? Math.ceil((validUntil.getTime() - now.getTime()) / (24 * 60 * 60 * 1000)) : null;
  return {
    ...obj,
    expired,
    accessible: !accessReason,
    accessReason,
    owner: owner ? { _id: owner._id, name: owner.name, email: owner.email } : null,
    userCount,
    lastLoginAt: usage.lastLoginAt || null,
    lastActiveUserName: activity?.lastActiveUserName || null,
    usageStatus: usage.usageStatus,
    daysSinceLogin: usage.daysSinceLogin,
    daysUntilExpiry,
    deadlineNear: typeof daysUntilExpiry === 'number' && daysUntilExpiry >= 0 && daysUntilExpiry <= 15,
  };
}

const list = asyncHandler(async (req, res) => {
  const companies = await Company.find().sort({ createdAt: -1 }).lean();
  const ids = companies.map((c) => c._id);
  const owners = await User.find({ _id: { $in: companies.map((c) => c.ownerId).filter(Boolean) } }).select('name email').lean();
  const ownerMap = new Map(owners.map((o) => [String(o._id), o]));
  const counts = await User.aggregate([
    { $match: { companyId: { $in: ids } } },
    { $group: { _id: '$companyId', count: { $sum: 1 } } },
  ]);
  const countMap = new Map(counts.map((c) => [String(c._id), c.count]));
  const activityRows = await User.aggregate([
    { $match: { companyId: { $in: ids }, lastLoginAt: { $ne: null } } },
    { $sort: { lastLoginAt: -1 } },
    { $group: { _id: '$companyId', lastLoginAt: { $first: '$lastLoginAt' }, lastActiveUserName: { $first: '$name' } } },
  ]);
  const activityMap = new Map(activityRows.map((r) => [String(r._id), r]));
  const data = companies.map((c) => toCompanyDto(c, ownerMap.get(String(c.ownerId)) || null, countMap.get(String(c._id)) || 0, activityMap.get(String(c._id)) || null));
  data.sort((a, b) => {
    const score = (x) => (x.usageStatus === 'active_today' ? 0 : x.deadlineNear ? 1 : x.expired ? 4 : x.usageStatus === 'active_recently' ? 2 : 3);
    const sa = score(a); const sb = score(b);
    if (sa !== sb) return sa - sb;
    const da = a.daysUntilExpiry ?? 9999; const db = b.daysUntilExpiry ?? 9999;
    if (da !== db) return da - db;
    return new Date(b.lastLoginAt || 0) - new Date(a.lastLoginAt || 0);
  });
  return ApiResponse.ok(res, data);
});

const getOne = asyncHandler(async (req, res) => {
  const company = await Company.findById(req.params.id);
  if (!company) throw ApiError.notFound('Company not found');
  const owner = company.ownerId ? await User.findById(company.ownerId).select('name email') : null;
  const userCount = await User.countDocuments({ companyId: company._id });
  const lastUser = await User.findOne({ companyId: company._id, lastLoginAt: { $ne: null } }).sort({ lastLoginAt: -1 }).select('name lastLoginAt').lean();
  const activity = lastUser ? { lastLoginAt: lastUser.lastLoginAt, lastActiveUserName: lastUser.name } : null;
  return ApiResponse.ok(res, toCompanyDto(company, owner, userCount, activity));
});

const create = asyncHandler(async (req, res) => {
  const { companyName, ownerName, ownerEmail, ownerPassword, validUntil, currency, phone, website, legalName, address, features, industryType, documentConfig, sidebarLayout } = req.body;
  const safeIndustry = INDUSTRY_TYPES.includes(industryType) ? industryType : 'Other';
  const { company, owner } = await provisionCompany({ companyName, ownerName, ownerEmail, ownerPassword, validUntil, currency, phone, website, legalName, address, features, industryType: safeIndustry, documentConfig, sidebarLayout });
  return ApiResponse.created(res, toCompanyDto(company, owner, 1));
});

function applyCompanyUpdate(company, body) {
  const fields = ['name', 'legalName', 'email', 'phone', 'website', 'taxId', 'registrationNumber', 'address', 'logo', 'currency', 'fiscalYearStartMonth', 'brandColor'];
  for (const f of fields) if (body[f] !== undefined) company[f] = body[f];
  if (body.validUntil !== undefined) {
    const dt = normalizeValidUntil(body.validUntil);
    if (!dt) throw ApiError.badRequest('Invalid validUntil date');
    company.validUntil = dt;
  }
  if (body.features !== undefined) {
    company.features = normalizeFeatures(body.features);
  }
  if (body.industryType !== undefined) {
    if (!INDUSTRY_TYPES.includes(body.industryType)) throw ApiError.badRequest('Invalid industry type');
    company.industryType = body.industryType;
  }
  if (body.documentConfig !== undefined || body.sidebarLayout !== undefined) {
    const nextSettings = { ...(company.settings && typeof company.settings === 'object' ? company.settings : {}) };
    if (body.documentConfig !== undefined) {
      nextSettings.documentConfig = normalizeDocumentConfig(body.documentConfig, body.industryType || company.industryType || 'Other');
    }
    if (body.sidebarLayout !== undefined) {
      nextSettings.sidebarLayout = normalizeSidebarLayout(body.sidebarLayout);
    }
    company.settings = nextSettings;
    company.markModified('settings');
  }
  if (body.status !== undefined) {
    if (!['active', 'inactive', 'suspended'].includes(body.status)) throw ApiError.badRequest('Invalid status');
    company.status = body.status;
    company.isActive = body.status === 'active';
    if (body.status === 'suspended' || body.status === 'inactive') company.suspendedAt = new Date();
    if (body.status === 'active') { company.suspendedAt = null; company.activatedAt = new Date(); }
  }
  normalizeCompanyStatus(company);
}

const update = asyncHandler(async (req, res) => {
  const company = await Company.findById(req.params.id);
  if (!company) throw ApiError.notFound('Company not found');
  applyCompanyUpdate(company, req.body);
  await company.save();
  const owner = company.ownerId ? await User.findById(company.ownerId).select('name email') : null;
  const userCount = await User.countDocuments({ companyId: company._id });
  return ApiResponse.ok(res, toCompanyDto(company, owner, userCount));
});

const activate = asyncHandler(async (req, res) => {
  const company = await Company.findById(req.params.id);
  if (!company) throw ApiError.notFound('Company not found');
  const dt = normalizeValidUntil(req.body.validUntil);
  if (!dt) throw ApiError.badRequest('validUntil is required');
  company.validUntil = dt;
  company.status = 'active';
  company.isActive = true;
  company.activatedAt = new Date();
  company.suspendedAt = null;
  normalizeCompanyStatus(company);
  await company.save();
  const owner = company.ownerId ? await User.findById(company.ownerId).select('name email') : null;
  const userCount = await User.countDocuments({ companyId: company._id });
  return ApiResponse.ok(res, toCompanyDto(company, owner, userCount));
});

const suspend = asyncHandler(async (req, res) => {
  const company = await Company.findById(req.params.id);
  if (!company) throw ApiError.notFound('Company not found');
  company.status = 'suspended';
  company.isActive = false;
  company.suspendedAt = new Date();
  await company.save();
  const owner = company.ownerId ? await User.findById(company.ownerId).select('name email') : null;
  const userCount = await User.countDocuments({ companyId: company._id });
  return ApiResponse.ok(res, toCompanyDto(company, owner, userCount));
});

module.exports = { list, getOne, create, update, activate, suspend };