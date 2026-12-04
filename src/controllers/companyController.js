const asyncHandler = require('../utils/asyncHandler');
const { ApiResponse } = require('../utils/ApiResponse');
const { User, Project, Invoice } = require('../models');
const { isCompanyExpired, companyAccessReason } = require('../utils/companyAccess');

const get = asyncHandler(async (req, res) => {
  const obj = req.company.toObject ? req.company.toObject() : { ...req.company };
  obj.expired = isCompanyExpired(req.company);
  obj.accessReason = companyAccessReason(req.company);
  return ApiResponse.ok(res, obj);
});

const update = asyncHandler(async (req, res) => {
  const editable = [
    'name',
    'legalName',
    'email',
    'phone',
    'website',
    'taxId',
    'registrationNumber',
    'address',
    'logo',
    'currency',
    'fiscalYearStartMonth',
    'brandColor',
  ];
  for (const field of editable) {
    if (req.body[field] !== undefined) req.company[field] = req.body[field];
  }
  await req.company.save();
  return ApiResponse.ok(res, req.company);
});

const overview = asyncHandler(async (req, res) => {
  const [userCount, projectCount, invoiceCount] = await Promise.all([
    User.countDocuments({ companyId: req.companyId }),
    Project.countDocuments({ companyId: req.companyId }),
    Invoice.countDocuments({ companyId: req.companyId }),
  ]);
  return ApiResponse.ok(res, { userCount, projectCount, invoiceCount, company: req.company });
});

module.exports = { get, update, overview };
