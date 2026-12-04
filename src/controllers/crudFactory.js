const asyncHandler = require('../utils/asyncHandler');
const ApiError = require('../utils/ApiError');
const { sendPaginated, ApiResponse } = require('../utils/ApiResponse');
const { logActivity } = require('../services/auditService');

function escapeRegex(str) {
  return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function applyFieldWhitelist(body, allowedFields) {
  if (!allowedFields) return { ...body };
  const out = {};
  for (const field of allowedFields) {
    if (Object.prototype.hasOwnProperty.call(body, field)) out[field] = body[field];
  }
  return out;
}

function buildCrud(Model, options = {}) {
  const {
    searchFields = [],
    filterFields = [],
    defaultSort = '-createdAt',
    populate = [],
    allowedFields,
    dateField = 'createdAt',
    beforeCreate,
    beforeUpdate,
    afterCreate,
    resourceName = Model.modelName,
    module = Model.modelName.toLowerCase(),
  } = options;

  const list = asyncHandler(async (req, res) => {
    const {
      q,
      page = 1,
      limit = 20,
      sort = defaultSort,
      startDate,
      endDate,
      ids,
      ...rest
    } = req.query;

    const filter = { companyId: req.companyId };

    if (ids) {
      filter._id = { $in: String(ids).split(',').filter(Boolean) };
    }

    for (const field of filterFields) {
      if (rest[field] !== undefined && rest[field] !== '') filter[field] = rest[field];
    }

    if (q && searchFields.length) {
      const regex = new RegExp(escapeRegex(String(q)), 'i');
      filter.$or = searchFields.map((field) => ({ [field]: regex }));
    }

    if (startDate || endDate) {
      filter[dateField] = {};
      if (startDate) filter[dateField].$gte = new Date(startDate);
      if (endDate) filter[dateField].$lte = new Date(endDate);
    }

    const pageNum = Math.max(1, parseInt(page, 10) || 1);
    const limitNum = Math.min(500, Math.max(1, parseInt(limit, 10) || 20));
    const sortSpec = String(sort)
      .split(',')
      .reduce((acc, part) => {
        const trimmed = part.trim();
        if (!trimmed) return acc;
        if (trimmed.startsWith('-')) acc[trimmed.slice(1)] = -1;
        else acc[trimmed] = 1;
        return acc;
      }, {});

    let query = Model.find(filter)
      .sort(sortSpec)
      .skip((pageNum - 1) * limitNum)
      .limit(limitNum);
    for (const pop of populate) query = query.populate(pop);

    const [items, total] = await Promise.all([query.lean({ getters: true }), Model.countDocuments(filter)]);
    return sendPaginated(res, { items, page: pageNum, limit: limitNum, total });
  });

  const getOne = asyncHandler(async (req, res) => {
    let query = Model.findOne({ _id: req.params.id, companyId: req.companyId });
    for (const pop of populate) query = query.populate(pop);
    const doc = await query;
    if (!doc) throw ApiError.notFound(`${resourceName} not found`);
    return ApiResponse.ok(res, doc);
  });

  const create = asyncHandler(async (req, res) => {
    const payload = applyFieldWhitelist(req.body, allowedFields);
    payload.companyId = req.companyId;
    if (req.user) payload.createdBy = payload.createdBy || req.user._id;

    if (beforeCreate) await beforeCreate(payload, req);

    if (Model.schema.path('createdBy') && !payload.createdBy) payload.createdBy = req.user._id;

    const doc = await Model.create(payload);
    if (afterCreate) await afterCreate(doc, req);

    await logActivity(req, {
      action: 'create',
      module,
      entityType: resourceName,
      entityId: doc._id,
      description: `Created ${resourceName}`,
    });

    return ApiResponse.created(res, doc);
  });

  const update = asyncHandler(async (req, res) => {
    const doc = await Model.findOne({ _id: req.params.id, companyId: req.companyId });
    if (!doc) throw ApiError.notFound(`${resourceName} not found`);

    const payload = applyFieldWhitelist(req.body, allowedFields);
    delete payload.companyId;
    if (beforeUpdate) await beforeUpdate(payload, doc, req);

    Object.assign(doc, payload);
    await doc.save();

    await logActivity(req, {
      action: 'update',
      module,
      entityType: resourceName,
      entityId: doc._id,
      description: `Updated ${resourceName}`,
    });

    return ApiResponse.ok(res, doc);
  });

  const remove = asyncHandler(async (req, res) => {
    const doc = await Model.findOneAndDelete({ _id: req.params.id, companyId: req.companyId });
    if (!doc) throw ApiError.notFound(`${resourceName} not found`);

    await logActivity(req, {
      action: 'delete',
      module,
      entityType: resourceName,
      entityId: doc._id,
      description: `Deleted ${resourceName}`,
    });

    return ApiResponse.ok(res, { id: doc._id }, null, 'Deleted');
  });

  const bulkRemove = asyncHandler(async (req, res) => {
    const ids = Array.isArray(req.body.ids) ? req.body.ids : [];
    if (!ids.length) throw ApiError.badRequest('No ids provided');
    const result = await Model.deleteMany({ _id: { $in: ids }, companyId: req.companyId });
    await logActivity(req, {
      action: 'bulk_delete',
      module,
      entityType: resourceName,
      description: `Deleted ${result.deletedCount} ${resourceName} records`,
    });
    return ApiResponse.ok(res, { deletedCount: result.deletedCount });
  });

  return { list, getOne, create, update, remove, bulkRemove, Model };
}

module.exports = { buildCrud, escapeRegex };
