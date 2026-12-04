const { Setting, AccountHead } = require('../models');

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

module.exports = { nextNumber, nextCode, backfillAccountHeadCodes };
