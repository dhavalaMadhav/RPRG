import { loadEnv } from './config/env.js';
import { getLogger } from './config/logger.js';
import { connectDatabase, disconnectDatabase } from './database/connection.js';
import { ensureSystemDefaults } from './services/master.service.js';
import { attachVoiceLiveWebSocket } from './services/voiceLive.service.js';
import { createApp } from './app.js';

async function start() {
  const env = loadEnv();
  const logger = getLogger();

  await connectDatabase();
  await ensureSystemDefaults();

  const app = createApp();
  const server = app.listen(env.PORT, () => {
    logger.info({ port: env.PORT, env: env.NODE_ENV }, 'RPRG Portal API server listening');
  });
  attachVoiceLiveWebSocket(server);

  const shutdown = async (signal) => {
    logger.info({ signal }, 'Shutting down HTTP server gracefully');
    server.close(async () => {
      await disconnectDatabase();
      process.exit(0);
    });
    setTimeout(() => process.exit(1), 10000).unref();
  };

  process.on('SIGINT', () => shutdown('SIGINT'));
  process.on('SIGTERM', () => shutdown('SIGTERM'));
}

start().catch((err) => {
  console.error('Failed to start RPRG Portal API server:', err);
  process.exit(1);
});
