import dns from 'dns';
import mongoose from 'mongoose';
import { getEnv } from '../config/env.js';
import { getLogger } from '../config/logger.js';

let isConnected = false;

export async function connectDatabase({ uri, dbName } = {}) {
  const logger = getLogger();
  const env = getEnv();
  const targetUri = uri || env.MONGODB_URI;
  const targetDb = dbName || env.MONGODB_DB_NAME;

  if (targetUri.includes('<db_password>')) {
    throw new Error(
      'MONGODB_URI still contains <db_password> placeholder. Supply the actual URL-encoded password in backend/.env.'
    );
  }

  dns.setDefaultResultOrder('ipv4first');
  mongoose.set('strictQuery', true);

  const connectOpts = {
    dbName: targetDb,
    maxPoolSize: 20,
    minPoolSize: 2,
    serverSelectionTimeoutMS: 10000,
    socketTimeoutMS: 45000,
    family: 4,
  };

  try {
    await mongoose.connect(targetUri, connectOpts);
  } catch (err) {
    if (err?.syscall === 'querySrv' || err?.code === 'ETIMEOUT' || err?.code === 'ESERVFAIL') {
      logger.warn('Local DNS SRV lookup timed out; retrying with IPv4 DNS resolvers (8.8.8.8, 1.1.1.1)');
      dns.setServers(['8.8.8.8', '1.1.1.1']);
      await mongoose.connect(targetUri, connectOpts);
    } else {
      throw err;
    }
  }

  isConnected = true;
  logger.info({ dbName: targetDb }, 'Connected to MongoDB');
  return mongoose.connection;
}

export async function disconnectDatabase() {
  const logger = getLogger();
  if (mongoose.connection.readyState !== 0) {
    await mongoose.disconnect();
    isConnected = false;
    logger.info('Disconnected from MongoDB');
  }
}

export function isDatabaseReady() {
  return isConnected && mongoose.connection.readyState === 1;
}

export async function runInTransaction(fn) {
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
