const app = require('../src/app');
const mongoose = require('mongoose');
const config = require('../src/config/env');

let cached = global.__mongooseConn;
if (!cached) cached = global.__mongooseConn = { conn: null, promise: null };

async function connectDB() {
  if (cached.conn && mongoose.connection.readyState === 1) return cached.conn;
  if (!cached.promise) {
    mongoose.set('strictQuery', true);
    cached.promise = mongoose.connect(config.mongoUri, {
      autoIndex: !config.isProd,
      serverSelectionTimeoutMS: 15000,
    }).then((m) => {
      cached.conn = m;
      return m;
    }).catch((err) => {
      cached.promise = null;
      throw err;
    });
  }
  cached.conn = await cached.promise;
  return cached.conn;
}

function setCors(req, res) {
  const origin = req.headers.origin;
  const allowed = String(config.clientOrigin || '')
    .split(',')
    .map((o) => o.trim())
    .filter(Boolean);
  if (origin && (allowed.includes(origin) || allowed.includes('*'))) {
    res.setHeader('Access-Control-Allow-Origin', origin);
    res.setHeader('Access-Control-Allow-Credentials', 'true');
    res.setHeader('Access-Control-Allow-Methods', 'GET,POST,PUT,PATCH,DELETE,OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
  }
  return origin;
}

module.exports = async (req, res) => {
  const origin = setCors(req, res);
  if (req.method === 'OPTIONS') {
    return res.status(204).end();
  }
  try {
    await connectDB();
    return app(req, res);
  } catch (err) {
    console.error('[serverless] boot error:', err && err.message ? err.message : err);
    if (origin && !res.getHeader('Access-Control-Allow-Origin')) setCors(req, res);
    return res.status(500).json({ success: false, message: 'Server startup error', detail: config.isProd ? undefined : String(err && err.message || err) });
  }
};
