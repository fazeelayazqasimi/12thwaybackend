const mongoose = require('mongoose');

let cachedSupport = null;

async function transactionsSupported() {
  if (cachedSupport !== null) return cachedSupport;
  try {
    const db = mongoose.connection.db;
    if (!db) return false;
    const info = await db.admin().command({ hello: 1 });
    cachedSupport = Boolean(info.setName || info.msg === 'isdbgrid');
  } catch (err) {
    cachedSupport = false;
  }
  return cachedSupport;
}

/**
 * Run a unit of work inside a MongoDB transaction when the deployment supports
 * replica sets / sharded clusters. On standalone servers it degrades gracefully
 * to a non-transactional execution so local development still works.
 *
 * @param {(session: import('mongoose').ClientSession | null) => Promise<any>} fn
 */
async function withTransaction(fn) {
  const supported = await transactionsSupported();
  if (!supported) {
    return fn(null);
  }

  const session = await mongoose.startSession();
  try {
    let result;
    await session.withTransaction(async () => {
      result = await fn(session);
    });
    return result;
  } finally {
    await session.endSession();
  }
}

module.exports = { withTransaction, transactionsSupported };
