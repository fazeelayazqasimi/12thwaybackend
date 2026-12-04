const asyncHandler = require('../utils/asyncHandler');
const ApiError = require('../utils/ApiError');
const { ApiResponse } = require('../utils/ApiResponse');
const { Setting } = require('../models');

const list = asyncHandler(async (req, res) => {
  const filter = { companyId: req.companyId };
  if (req.query.group) filter.group = req.query.group;
  filter.key = { $not: /^sequence:/ };
  const settings = await Setting.find(filter).sort({ group: 1, key: 1 }).lean();
  return ApiResponse.ok(res, settings);
});

const upsert = asyncHandler(async (req, res) => {
  const { key, value, group = 'general', description } = req.body;
  if (!key) throw ApiError.badRequest('Setting key is required');
  if (String(key).startsWith('sequence:')) throw ApiError.badRequest('Reserved setting key');

  const setting = await Setting.findOneAndUpdate(
    { companyId: req.companyId, key },
    { $set: { value, group, description } },
    { new: true, upsert: true, setDefaultsOnInsert: true }
  );
  return ApiResponse.ok(res, setting);
});

const remove = asyncHandler(async (req, res) => {
  const setting = await Setting.findOneAndDelete({ _id: req.params.id, companyId: req.companyId });
  if (!setting) throw ApiError.notFound('Setting not found');
  return ApiResponse.ok(res, { id: setting._id }, null, 'Deleted');
});

const upsertMany = asyncHandler(async (req, res) => {
  const items = Array.isArray(req.body.settings) ? req.body.settings : [];
  if (!items.length) throw ApiError.badRequest('No settings provided');
  const results = [];
  for (const item of items) {
    if (!item.key || String(item.key).startsWith('sequence:')) continue;
    // eslint-disable-next-line no-await-in-loop
    const setting = await Setting.findOneAndUpdate(
      { companyId: req.companyId, key: item.key },
      { $set: { value: item.value, group: item.group || 'general' } },
      { new: true, upsert: true, setDefaultsOnInsert: true }
    );
    results.push(setting);
  }
  return ApiResponse.ok(res, results);
});

module.exports = { list, upsert, upsertMany, remove };
