const asyncHandler = require('../utils/asyncHandler');
const ApiError = require('../utils/ApiError');
const { ApiResponse } = require('../utils/ApiResponse');
const { Company, User } = require('../models');
const { provisionCompany, normalizeValidUntil } = require('../services/provisioningService');
const { normalizeFeatures } = require('../config/features');
const { companyAccessReason, isCompanyExpired, normalizeCompanyStatus } = require('../utils/companyAccess');

function toCompanyDto(company, owner = null, userCount = 0) {
  normalizeCompanyStatus(company);
  const expired = isCompanyExpired(company);
  const accessReason = companyAccessReason(company);
  return {
    ...company.toObject(),
    expired,
    accessible: !accessReason,
    accessReason,
    owner: owner ? { _id: owner._id, name: owner.name, email: owner.email } : null,
    userCount,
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
  const data = companies.map((c) => {
    const obj = { ...c };
    normalizeCompanyStatus(obj);
    const expired = isCompanyExpired(obj);
    const accessReason = companyAccessReason(obj);
    return { ...obj, expired, accessible: !accessReason, accessReason, owner: ownerMap.get(String(c.ownerId)) || null, userCount: countMap.get(String(c._id)) || 0 };
  });
  return ApiResponse.ok(res, data);
});

const getOne = asyncHandler(async (req, res) => {
  const company = await Company.findById(req.params.id);
  if (!company) throw ApiError.notFound('Company not found');
  const owner = company.ownerId ? await User.findById(company.ownerId).select('name email') : null;
  const userCount = await User.countDocuments({ companyId: company._id });
  return ApiResponse.ok(res, toCompanyDto(company, owner, userCount));
});

const create = asyncHandler(async (req, res) => {
  const { companyName, ownerName, ownerEmail, ownerPassword, validUntil, currency, phone, website, legalName, address, features } = req.body;
  const { company, owner } = await provisionCompany({ companyName, ownerName, ownerEmail, ownerPassword, validUntil, currency, phone, website, legalName, address, features });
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