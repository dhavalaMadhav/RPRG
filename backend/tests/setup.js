import os from 'os';
import path from 'path';
import fs from 'fs/promises';
import { MongoMemoryReplSet } from 'mongodb-memory-server';
import mongoose from 'mongoose';
import { loadEnv } from '../src/config/env.js';
import { connectDatabase, disconnectDatabase } from '../src/database/connection.js';
import { ensureSystemDefaults } from '../src/services/master.service.js';
import { resetStorageAdapter } from '../src/storage/storageAdapter.js';

let replSet = null;
let tmpUploadDir = null;

export async function startTestEnv() {
  tmpUploadDir = await fs.mkdtemp(path.join(os.tmpdir(), 'rprg-test-uploads-'));
  replSet = await MongoMemoryReplSet.create({
    replSet: { count: 1, storageEngine: 'wiredTiger' },
  });
  const uri = replSet.getUri();

  process.env.NODE_ENV = 'test';
  process.env.MONGODB_URI = uri;
  process.env.MONGODB_DB_NAME = 'rprg_portal_test';
  process.env.APP_ORIGIN = 'http://localhost:5173';
  process.env.JWT_ACCESS_SECRET = 'test_access_secret_key_for_isolated_tests_only_123456';
  process.env.JWT_REFRESH_SECRET = 'test_refresh_secret_key_for_isolated_tests_only_123456';
  process.env.FIELD_ENCRYPTION_KEY = 'test_field_enc_key_for_isolated_tests_only_12345678';
  process.env.PAN_SEARCH_HMAC_KEY = 'test_pan_hmac_key_for_isolated_tests_only_123456789';
  process.env.MFA_ENCRYPTION_KEY = 'test_mfa_enc_key_for_isolated_tests_only_1234567890';
  process.env.STORAGE_DRIVER = 'local';
  process.env.LOCAL_STORAGE_PATH = tmpUploadDir;
  process.env.LOG_LEVEL = 'silent';

  loadEnv(process.env);
  resetStorageAdapter();
  await connectDatabase({ uri, dbName: 'rprg_portal_test' });
  await ensureSystemDefaults();
}

export async function clearTestCollections() {
  const collections = mongoose.connection.collections;
  for (const name of Object.keys(collections)) {
    if (name === 'roles' || name === 'reportTemplates' || name === 'masterData' || name === 'locations') {
      continue;
    }
    await collections[name].deleteMany({});
  }
}

export async function stopTestEnv() {
  await disconnectDatabase();
  if (replSet) {
    await replSet.stop();
  }
  if (tmpUploadDir) {
    await fs.rm(tmpUploadDir, { recursive: true, force: true }).catch(() => {});
  }
}
