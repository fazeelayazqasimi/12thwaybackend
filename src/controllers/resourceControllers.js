const {
  Client,
  Lead,
  Service,
  Project,
  Task,
  Milestone,
  Expense,
  Invoice,
  Quotation,
  PurchaseOrder,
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
  ItemType,
  CompanyReserve,
} = require('../models');
const { buildCrud } = require('./crudFactory');
const { nextAccountHeadCode } = require('../services/sequenceService');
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
  searchFields: ['name', 'sku', 'location'],
  filterFields: ['status', 'typeId'],
  populate: ['typeId'],
  allowedFields: ['name', 'sku', 'typeId', 'quantity', 'unit', 'unitCost', 'unitPrice', 'reorderLevel', 'location', 'status', 'notes'],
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
  populate: ['headId', 'chartOfAccountId'],
  allowedFields: ['name', 'accountNumber', 'type', 'headId', 'chartOfAccountId', 'bankName', 'openingBalance', 'currentBalance', 'currency', 'isDefault', 'isActive'],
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

async function recodeHeadSubtree(companyId, parentId, parentCode) {
  const kids = await AccountHead.find({ companyId, parentId })
    .sort({ createdAt: 1 })
    .select('_id')
    .lean();
  for (let index = 0; index < kids.length; index += 1) {
    const code = `${parentCode}.${index + 1}`;
    await AccountHead.updateOne({ _id: kids[index]._id, companyId }, { $set: { code } });
    await recodeHeadSubtree(companyId, kids[index]._id, code);
  }
}

const accountHeadController = buildCrud(AccountHead, {
  searchFields: ['name', 'code', 'description'],
  filterFields: ['parentId', 'isActive'],
  populate: ['parentId'],
  defaultSort: 'createdAt',
  allowedFields: ['name', 'code', 'parentId', 'type', 'subtype', 'normalBalance', 'openingBalance', 'description', 'isActive'],
  module: 'accounting',
  beforeCreate: async (payload) => {
    if (!payload.code || !String(payload.code).trim()) {
      payload.code = await nextAccountHeadCode(payload.companyId, payload.parentId || null);
    }
  },
  beforeUpdate: async (payload, doc) => {
    const has = (key) => Object.prototype.hasOwnProperty.call(payload, key);
    const parentProvided = has('parentId');
    const nextParentId = parentProvided ? payload.parentId || null : doc.parentId;
    const parentChanged = String(nextParentId || '') !== String(doc.parentId || '');

    if (parentProvided && nextParentId) {
      if (String(nextParentId) === String(doc._id)) {
        throw ApiError.badRequest('A head account cannot be its own parent');
      }
      let currentId = nextParentId;
      const seen = new Set();
      while (currentId) {
        if (String(currentId) === String(doc._id)) {
          throw ApiError.badRequest('A head account cannot be moved under its own sub account');
        }
        if (seen.has(String(currentId))) break;
        seen.add(String(currentId));
        const parent = await AccountHead.findOne({ _id: currentId, companyId: doc.companyId })
          .select('parentId')
          .lean();
        currentId = parent?.parentId || null;
      }
    }

    const providedCode = has('code') && String(payload.code || '').trim();
    const codeChangedByUser = providedCode && String(payload.code).trim() !== String(doc.code || '');

    if (codeChangedByUser) {
      payload.code = String(payload.code).trim();
    } else if (parentChanged || !String(doc.code || '').trim()) {
      payload.code = await nextAccountHeadCode(doc.companyId, nextParentId);
    } else if (!providedCode) {
      delete payload.code;
    }

    if (payload.code && String(payload.code) !== String(doc.code || '')) {
      await recodeHeadSubtree(doc.companyId, doc._id, String(payload.code));
    }
  },
});

accountHeadController.roots = asyncHandler(async (req, res) => {
  const items = await AccountHead.find({ companyId: req.companyId, parentId: null }).sort({ name: 1 });
  return ApiResponse.ok(res, items);
});

accountHeadController.profile = asyncHandler(async (req, res) => {
  const head = await AccountHead.findOne({ _id: req.params.id, companyId: req.companyId }).populate('parentId');
  if (!head) throw ApiError.notFound('Account head not found');

  const ancestors = [];
  const seenAncestors = new Set([String(head._id)]);
  let cursor = head.parentId;
  while (cursor) {
    const parentId = cursor._id || cursor;
    const parent = await AccountHead.findOne({ _id: parentId, companyId: req.companyId }).populate('parentId');
    if (!parent) break;
    ancestors.unshift(parent);
    if (seenAncestors.has(String(parent._id))) break;
    seenAncestors.add(String(parent._id));
    cursor = parent.parentId;
  }

  const allHeads = await AccountHead.find({ companyId: req.companyId })
    .select('_id parentId name code')
    .lean();
  const childrenMap = new Map();
  allHeads.forEach((row) => {
    const pid = row.parentId ? String(row.parentId) : null;
    if (!pid) return;
    if (!childrenMap.has(pid)) childrenMap.set(pid, []);
    childrenMap.get(pid).push(row);
  });
  const descendants = [];
  const collect = (id) => {
    (childrenMap.get(String(id)) || []).forEach((child) => {
      descendants.push(child);
      collect(child._id);
    });
  };
  collect(head._id);

  const ids = [head._id, ...descendants.map((item) => item._id)];

  const [invoices, purchases, quotations, expenses, services, assets] = await Promise.all([
    Invoice.find({ companyId: req.companyId, $or: [{ headId: { $in: ids } }, { 'items.headId': { $in: ids } }] })
      .select('invoiceNumber issueDate total status headId items')
      .lean({ getters: true }),
    PurchaseOrder.find({ companyId: req.companyId, $or: [{ headId: { $in: ids } }, { 'items.headId': { $in: ids } }] })
      .select('purchaseNumber orderDate total status headId items')
      .lean({ getters: true }),
    Quotation.find({ companyId: req.companyId, $or: [{ headId: { $in: ids } }, { 'items.headId': { $in: ids } }] })
      .select('quotationNumber issueDate total status headId items')
      .lean({ getters: true }),
    Expense.find({ companyId: req.companyId, headId: { $in: ids } })
      .select('expenseNumber date total amount status description')
      .lean({ getters: true }),
    Service.find({ companyId: req.companyId, headId: { $in: ids } })
      .select('name category price unit status')
      .lean(),
    Asset.find({ companyId: req.companyId, headId: { $in: ids } })
      .select('name code category purchaseCost currentValue status')
      .lean(),
  ]);

  const idSet = new Set(ids.map((id) => String(id)));
  const sumLines = (docs) =>
    docs.reduce((total, doc) => {
      if (doc.headId && idSet.has(String(doc.headId))) return total + Number(doc.total || 0);
      (doc.items || []).forEach((line) => {
        if (line.headId && idSet.has(String(line.headId))) total += Number(line.amount || 0);
      });
      return total;
    }, 0);

  const invoiceTotal = sumLines(invoices);
  const purchaseTotal = sumLines(purchases);
  const quotationTotal = sumLines(quotations);
  const expenseTotal = expenses.reduce((sum, row) => sum + Number(row.total ?? row.amount ?? 0), 0);

  const filterLines = (docs) =>
    docs.map((doc) => ({
      ...doc,
      items: doc.headId && idSet.has(String(doc.headId))
        ? doc.items || []
        : (doc.items || []).filter((line) => line.headId && idSet.has(String(line.headId))),
    }));

  return ApiResponse.ok(res, {
    head,
    ancestors,
    descendants,
    summary: {
      invoiceTotal,
      purchaseTotal,
      quotationTotal,
      expenseTotal,
      grandTotal: invoiceTotal + purchaseTotal + quotationTotal + expenseTotal,
      counts: {
        invoices: invoices.length,
        purchases: purchases.length,
        quotations: quotations.length,
        expenses: expenses.length,
        services: services.length,
        assets: assets.length,
      },
    },
    transactions: {
      invoices: filterLines(invoices),
      purchases: filterLines(purchases),
      quotations: filterLines(quotations),
      expenses,
    },
    items: { services, assets },
  });
});

const itemTypeController = buildCrud(ItemType, {
  searchFields: ['name'],
  filterFields: ['parentId', 'isActive'],
  populate: ['parentId'],
  defaultSort: 'createdAt',
  allowedFields: ['name', 'parentId', 'isActive'],
  module: 'inventory',
  beforeUpdate: async (payload, doc) => {
    if (!payload.parentId) return;
    if (String(payload.parentId) === String(doc._id)) {
      throw ApiError.badRequest('An item type cannot be its own parent');
    }
    let currentId = payload.parentId;
    const seen = new Set();
    while (currentId) {
      if (String(currentId) === String(doc._id)) {
        throw ApiError.badRequest('An item type cannot be moved under its own sub type');
      }
      if (seen.has(String(currentId))) break;
      seen.add(String(currentId));
      const parent = await ItemType.findOne({ _id: currentId, companyId: doc.companyId })
        .select('parentId')
        .lean();
      currentId = parent?.parentId || null;
    }
  },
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
  itemTypeController,
  companyReserveController,
};
