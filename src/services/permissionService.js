const { Permission } = require('../models');
const { PERMISSION_MODULES, PERMISSION_ACTIONS } = require('../config/constants');

async function ensureCatalog() {
  const ops = [];
  for (const module of PERMISSION_MODULES) {
    for (const action of PERMISSION_ACTIONS) {
      ops.push({
        updateOne: {
          filter: { key: `${module}:${action}` },
          update: {
            $setOnInsert: {
              key: `${module}:${action}`,
              module,
              action,
              description: `${action[0].toUpperCase()}${action.slice(1)} ${module}`,
              isSystem: true,
            },
          },
          upsert: true,
        },
      });
    }
  }
  await Permission.bulkWrite(ops, { ordered: false });
}

async function listGrouped() {
  await ensureCatalog();
  const permissions = await Permission.find().sort({ module: 1, action: 1 }).lean();
  const grouped = {};
  for (const p of permissions) {
    if (!grouped[p.module]) grouped[p.module] = [];
    grouped[p.module].push({ key: p.key, action: p.action, description: p.description });
  }
  return { permissions, grouped };
}

module.exports = { ensureCatalog, listGrouped };
