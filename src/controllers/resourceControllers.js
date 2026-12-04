const {
  Client,
  Lead,
  Service,
  Project,
  Task,
  Milestone,
  Vendor,
  Asset,
  Inventory,
  Document,
  Employee,
  Attendance,
  Partner,
  Investor,
  Account,
  ChartOfAccount,
  AccountHead,
  CompanyReserve,
} = require('../models');
const { buildCrud } = require('./crudFactory');
const { nextCode } = require('../services/sequenceService');
const asyncHandler = require('../utils/asyncHandler');
const ApiError = require('../utils/ApiError');
const { ApiResponse } = require('../utils/ApiResponse');

const clientController = buildCrud(Client, {
  searchFields: ['name', 'companyName', 'email', 'phone'],
  filterFields: ['status'],
  populate: [],
  allowedFields: ['name', 'companyName', 'email', 'phone', 'website', 'taxId', 'address', 'status', 'creditLimit', 'notes'],
  module: 'clients',
});

const leadController = buildCrud(Lead, {
  searchFields: ['name', 'companyName', 'email', 'phone'],
  filterFields: ['status', 'source', 'assignedTo'],
  populate: ['assignedTo'],
  allowedFields: ['name', 'companyName', 'email', 'phone', 'source', 'status', 'value', 'probability', 'assignedTo', 'expectedCloseDate', 'notes'],
  module: 'leads',
});

const serviceController = buildCrud(Service, {
  searchFields: ['name', 'category', 'description'],
  filterFields: ['status', 'category', 'headId', 'subHeadId'],
  populate: ['headId', 'subHeadId'],
  allowedFields: ['name', 'description', 'category', 'headId', 'subHeadId', 'price', 'unit', 'taxRate', 'status'],
  module: 'services',
});

const projectController = buildCrud(Project, {
  searchFields: ['name', 'code', 'description'],
  filterFields: ['status', 'priority', 'clientId', 'managerId'],
  populate: ['clientId', 'serviceId', 'managerId', 'members'],
  allowedFields: ['name', 'code', 'clientId', 'serviceId', 'description', 'status', 'priority', 'budget', 'startDate', 'endDate', 'progress', 'managerId', 'members', 'notes'],
  module: 'projects',
});

const taskController = buildCrud(Task, {
  searchFields: ['title', 'description'],
  filterFields: ['status', 'priority', 'projectId', 'assignedTo'],
  populate: ['assignedTo', 'projectId'],
  allowedFields: ['projectId', 'title', 'description', 'status', 'priority', 'assignedTo', 'dueDate', 'estimatedHours', 'actualHours', 'tags', 'completedAt'],
  module: 'tasks',
});

const milestoneController = buildCrud(Milestone, {
  searchFields: ['title', 'description'],
  filterFields: ['projectId', 'status'],
  populate: ['projectId'],
  allowedFields: ['projectId', 'title', 'description', 'dueDate', 'amount', 'status', 'completedAt'],
  module: 'milestones',
});

const vendorController = buildCrud(Vendor, {
  searchFields: ['name', 'email', 'phone', 'category', 'contactPerson'],
  filterFields: ['status', 'category'],
  allowedFields: ['name', 'contactPerson', 'email', 'phone', 'address', 'category', 'taxId', 'status', 'payableBalance', 'notes'],
  module: 'vendors',
});

const assetController = buildCrud(Asset, {
  searchFields: ['name', 'code', 'category', 'location'],
  filterFields: ['status', 'category', 'headId', 'subHeadId'],
  populate: ['headId', 'subHeadId'],
  allowedFields: ['name', 'code', 'category', 'headId', 'subHeadId', 'purchaseDate', 'purchaseCost', 'salvageValue', 'usefulLifeYears', 'accumulatedDepreciation', 'currentValue', 'status', 'location', 'assignedTo', 'notes'],
  module: 'assets',
});

const inventoryController = buildCrud(Inventory, {
  searchFields: ['name', 'sku', 'category', 'location'],
  filterFields: ['status', 'category', 'headId', 'subHeadId'],
  populate: ['headId', 'subHeadId'],
  allowedFields: ['name', 'sku', 'category', 'headId', 'subHeadId', 'quantity', 'unit', 'unitCost', 'unitPrice', 'reorderLevel', 'location', 'status', 'notes'],
  module: 'inventory',
});

const documentController = buildCrud(Document, {
  searchFields: ['name', 'type', 'tags'],
  filterFields: ['relatedModel', 'relatedId', 'visibility'],
  populate: ['uploadedBy'],
  allowedFields: ['name', 'type', 'fileUrl', 'mimeType', 'size', 'relatedModel', 'relatedId', 'tags', 'visibility', 'notes'],
  module: 'documents',
});

const employeeController = buildCrud(Employee, {
  searchFields: ['firstName', 'lastName', 'email', 'employeeNumber', 'position', 'department'],
  filterFields: ['status', 'department'],
  allowedFields: ['employeeNumber', 'firstName', 'lastName', 'email', 'phone', 'position', 'department', 'salary', 'payFrequency', 'hireDate', 'status', 'bankAccount', 'address', 'userId', 'notes'],
  module: 'employees',
});

employeeController.summary = asyncHandler(async (req, res) => {
  const [agg] = await Employee.aggregate([
    { $match: { companyId: req.companyId } },
    {
      $group: {
        _id: null,
        total: { $sum: 1 },
        active: { $sum: { $cond: [{ $eq: ['$status', 'active'] }, 1, 0] } },
        onLeave: { $sum: { $cond: [{ $eq: ['$status', 'on_leave'] }, 1, 0] } },
        terminated: { $sum: { $cond: [{ $eq: ['$status', 'terminated'] }, 1, 0] } },
      },
    },
  ]);
  return ApiResponse.ok(res, agg || { total: 0, active: 0, onLeave: 0, terminated: 0 });
});

const attendanceController = buildCrud(Attendance, {
  searchFields: [],
  filterFields: ['employeeId', 'status'],
  populate: ['employeeId'],
  dateField: 'date',
  allowedFields: ['employeeId', 'date', 'checkIn', 'checkOut', 'status', 'hoursWorked', 'notes'],
  module: 'attendance',
});

attendanceController.summary = asyncHandler(async (req, res) => {
  const [agg] = await Attendance.aggregate([
    { $match: { companyId: req.companyId } },
    {
      $group: {
        _id: null,
        total: { $sum: 1 },
        present: { $sum: { $cond: [{ $eq: ['$status', 'present'] }, 1, 0] } },
        absent: { $sum: { $cond: [{ $eq: ['$status', 'absent'] }, 1, 0] } },
        leave: { $sum: { $cond: [{ $in: ['$status', ['leave', 'half_day']] }, 1, 0] } },
        late: { $sum: { $cond: [{ $eq: ['$status', 'late'] }, 1, 0] } },
      },
    },
  ]);
  return ApiResponse.ok(res, agg || { total: 0, present: 0, absent: 0, leave: 0, late: 0 });
});

const partnerController = buildCrud(Partner, {
  searchFields: ['name', 'email', 'phone', 'title'],
  filterFields: ['role', 'isActive'],
  allowedFields: ['userId', 'name', 'role', 'title', 'email', 'phone', 'ownershipPercentage', 'profitSharePercentage', 'votingRightsPercentage', 'investmentCommitment', 'capitalContributed', 'joinedAt', 'isActive', 'notes'],
  module: 'partners',
});

const investorController = buildCrud(Investor, {
  searchFields: ['name', 'email', 'phone'],
  filterFields: ['status', 'type'],
  allowedFields: ['partnerId', 'name', 'email', 'phone', 'type', 'totalInvested', 'status', 'notes'],
  module: 'investors',
});

const accountController = buildCrud(Account, {
  searchFields: ['name', 'accountNumber', 'bankName'],
  filterFields: ['type', 'isActive'],
  populate: ['chartOfAccountId'],
  allowedFields: ['name', 'accountNumber', 'type', 'chartOfAccountId', 'bankName', 'openingBalance', 'currentBalance', 'currency', 'isDefault', 'isActive'],
  module: 'accounts',
});

const chartOfAccountController = buildCrud(ChartOfAccount, {
  searchFields: ['code', 'name', 'description'],
  filterFields: ['type', 'isActive', 'subtype'],
  populate: ['parentId'],
  defaultSort: 'code',
  allowedFields: ['code', 'name', 'type', 'subtype', 'parentId', 'normalBalance', 'description', 'openingBalance', 'isActive'],
  module: 'accounting',
  beforeUpdate: (payload, doc) => {
    if (payload.parentId && String(payload.parentId) === String(doc._id)) {
      throw ApiError.badRequest('An account cannot be its own parent');
    }
  },
});

chartOfAccountController.roots = asyncHandler(async (req, res) => {
  const items = await ChartOfAccount.find({ companyId: req.companyId, parentId: null }).sort({ code: 1 });
  return ApiResponse.ok(res, items);
});

const accountHeadController = buildCrud(AccountHead, {
  searchFields: ['name', 'code', 'description'],
  filterFields: ['parentId', 'isActive'],
  populate: ['parentId'],
  defaultSort: 'name',
  allowedFields: ['name', 'code', 'parentId', 'description', 'isActive', 'sortOrder'],
  module: 'accounting',
  beforeCreate: async (payload) => {
    if (!payload.code || !String(payload.code).trim()) {
      payload.code = await nextCode(payload.companyId, 'account-head', { prefix: '#', pad: 3 });
    }
  },
  beforeUpdate: (payload, doc) => {
    if (payload.parentId && String(payload.parentId) === String(doc._id)) {
      throw ApiError.badRequest('A head account cannot be its own parent');
    }
  },
});

accountHeadController.roots = asyncHandler(async (req, res) => {
  const items = await AccountHead.find({ companyId: req.companyId, parentId: null }).sort({ name: 1 });
  return ApiResponse.ok(res, items);
});

const companyReserveController = buildCrud(CompanyReserve, {
  searchFields: ['name', 'description'],
  filterFields: ['type', 'isActive'],
  allowedFields: ['name', 'type', 'balance', 'targetAmount', 'reservePercentage', 'description', 'isActive'],
  module: 'reserves',
});

module.exports = {
  clientController,
  leadController,
  serviceController,
  projectController,
  taskController,
  milestoneController,
  vendorController,
  assetController,
  inventoryController,
  documentController,
  employeeController,
  attendanceController,
  partnerController,
  investorController,
  accountController,
  chartOfAccountController,
  accountHeadController,
  companyReserveController,
};
