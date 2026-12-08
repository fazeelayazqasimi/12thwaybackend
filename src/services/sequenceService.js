const { Setting, AccountHead } = require('../models');
const ApiError = require('../utils/ApiError');

/**
 * Atomically generates a human readable document number, e.g. INV-2026-0001.
 * Optionally participates in a MongoDB session so numbers roll back with the
 * surrounding transaction.
 */
async function nextNumber(companyId, key, prefix, session = null) {
  const year = new Date().getFullYear();
  const settingKey = `sequence:${key}:${year}`;

  const query = Setting.findOneAndUpdate(
    { companyId, key: settingKey },
    {
      $inc: { 'value.seq': 1 },
      $setOnInsert: { companyId, key: settingKey, group: 'sequence', isSystem: true },
    },
    { new: true, upsert: true, setDefaultsOnInsert: true, session }
  );

  const doc = await query;
  const seq = (doc?.value && doc.value.seq) || 1;
  return `${prefix}-${year}-${String(seq).padStart(4, '0')}`;
}

/**
 * Generates a compact sequential code such as #001. The sequence is kept per
 * company and does not reset yearly, so codes stay stable over time.
 */
async function nextCode(companyId, key, { prefix = '', pad = 3, session = null } = {}) {
  const settingKey = `code:${key}`;

  const query = Setting.findOneAndUpdate(
    { companyId, key: settingKey },
    {
      $inc: { 'value.seq': 1 },
      $setOnInsert: { companyId, key: settingKey, group: 'sequence', isSystem: true },
    },
    { new: true, upsert: true, setDefaultsOnInsert: true, session }
  );

  const doc = await query;
  const seq = (doc?.value && doc.value.seq) || 1;
  return `${prefix}${String(seq).padStart(pad, '0')}`;
}

/**
 * Generates a parent-wise hierarchical account head code:
 * roots are 1, 2, 3...; children are <parent>.<index> (1.1, 1.2...);
 * deeper levels continue the same way (1.1.1...).
 */
async function nextAccountHeadCode(companyId, parentId) {
  if (!parentId) {
    const roots = await AccountHead.find({
      companyId,
      $or: [{ parentId: null }, { parentId: { $exists: false } }],
    })
      .select('code')
      .lean();
    const max = roots.reduce((value, row) => {
      const parsed = parseInt(String(row.code || '').split('.')[0], 10);
      return Number.isFinite(parsed) ? Math.max(value, parsed) : value;
    }, 0);
    return String(max + 1);
  }

  const parent = await AccountHead.findOne({ _id: parentId, companyId }).select('code parentId').lean();
  if (!parent) throw ApiError.badRequest('Parent head not found');

  let parentCode = parent.code;
  if (!parentCode) {
    parentCode = await nextAccountHeadCode(companyId, parent.parentId || null);
    await AccountHead.updateOne({ _id: parentId, companyId }, { $set: { code: parentCode } });
  }

  const prefix = `${parentCode}.`;
  const siblings = await AccountHead.find({ companyId, parentId }).select('code').lean();
  const max = siblings.reduce((value, row) => {
    const code = String(row.code || '');
    if (!code.startsWith(prefix)) return value;
    const parsed = parseInt(code.slice(prefix.length).split('.')[0], 10);
    return Number.isFinite(parsed) ? Math.max(value, parsed) : value;
  }, 0);
  return `${prefix}${max + 1}`;
}

const HEAD_CODE_MIGRATION_KEY = 'sequence:account-head-hier-v1';

/**
 * One-time migration: re-codes every account head into the parent-wise
 * hierarchical scheme (1, 1.1, 1.1.1...). Runs once per company.
 */
async function recodeAccountHeadCodes() {
  const companyIds = await AccountHead.distinct('companyId');

  for (const companyId of companyIds) {
    const marker = await Setting.findOne({ companyId, key: HEAD_CODE_MIGRATION_KEY });
    if (marker) continue;

    const heads = await AccountHead.find({ companyId })
      .select('_id parentId createdAt code')
      .sort({ createdAt: 1 })
      .lean();

    const idSet = new Set(heads.map((head) => String(head._id)));
    const childrenMap = new Map();
    const roots = [];
    for (const head of heads) {
      const pid = head.parentId ? String(head.parentId) : null;
      if (pid && idSet.has(pid)) {
        if (!childrenMap.has(pid)) childrenMap.set(pid, []);
        childrenMap.get(pid).push(head);
      } else {
        roots.push(head);
      }
    }

    const updates = [];
    const visit = (node, code) => {
      updates.push({ updateOne: { filter: { _id: node._id }, update: { $set: { code } } } });
      const kids = childrenMap.get(String(node._id)) || [];
      kids.forEach((kid, index) => visit(kid, `${code}.${index + 1}`));
    };
    roots.forEach((root, index) => visit(root, String(index + 1)));

    if (updates.length) await AccountHead.bulkWrite(updates);

    await Setting.findOneAndUpdate(
      { companyId, key: HEAD_CODE_MIGRATION_KEY },
      {
        $setOnInsert: {
          companyId,
          key: HEAD_CODE_MIGRATION_KEY,
          group: 'sequence',
          isSystem: true,
          'value.seq': 0,
        },
      },
      { upsert: true, setDefaultsOnInsert: true }
    );
  }
}

/**
 * Assigns system-generated codes to any account head created before codes were
 * automatic. Safe to run on every boot: only entries without a code are touched.
 */
async function backfillAccountHeadCodes() {
  const missingFilter = {
    $or: [{ code: { $exists: false } }, { code: null }, { code: '' }],
  };
  const companyIds = await AccountHead.distinct('companyId', missingFilter);
  const settingKey = 'code:account-head';

  for (const companyId of companyIds) {
    const coded = await AccountHead.find({ companyId, code: { $regex: /^#\d+$/ } })
      .select('code')
      .lean();
    const max = coded.reduce((value, row) => {
      const parsed = parseInt(String(row.code).slice(1), 10);
      return Number.isFinite(parsed) ? Math.max(value, parsed) : value;
    }, 0);

    if (max > 0) {
      const setting = await Setting.findOne({ companyId, key: settingKey });
      const current = (setting?.value && setting.value.seq) || 0;
      if (current < max) {
        await Setting.findOneAndUpdate(
          { companyId, key: settingKey },
          {
            $set: { 'value.seq': max },
            $setOnInsert: { companyId, key: settingKey, group: 'sequence', isSystem: true },
          },
          { upsert: true, setDefaultsOnInsert: true }
        );
      }
    }

    const missing = await AccountHead.find({ companyId, ...missingFilter }).sort({ createdAt: 1 });
    for (const doc of missing) {
      doc.code = await nextCode(companyId, 'account-head', { prefix: '#', pad: 3 });
      await doc.save();
    }
  }
}

module.exports = {
  nextNumber,
  nextCode,
  nextAccountHeadCode,
  recodeAccountHeadCodes,
  backfillAccountHeadCodes,
};
