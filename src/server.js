const app = require('./app');
const config = require('./config/env');
const { connectDB } = require('./config/db');
const { recodeAccountHeadCodes } = require('./services/sequenceService');
const { migrateToHeadLedger } = require('./services/ledgerMigrationService');

async function start() {
  try {
    await connectDB();
    await recodeAccountHeadCodes().catch((err) => {
      // eslint-disable-next-line no-console
      console.error('[server] Account head code migration skipped:', err.message);
    });
    await migrateToHeadLedger();
    const server = app.listen(config.port, () => {
      // eslint-disable-next-line no-console
      console.log(`[server] API listening on http://localhost:${config.port} (${config.nodeEnv})`);
    });

    const shutdown = async (signal) => {
      // eslint-disable-next-line no-console
      console.log(`[server] ${signal} received, shutting down`);
      server.close(async () => {
        const mongoose = require('mongoose');
        await mongoose.connection.close();
        process.exit(0);
      });
    };

    process.on('SIGINT', () => shutdown('SIGINT'));
    process.on('SIGTERM', () => shutdown('SIGTERM'));
  } catch (err) {
    // eslint-disable-next-line no-console
    console.error('[server] Failed to start:', err);
    process.exit(1);
  }
}

start();
