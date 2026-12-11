import { loadEnv } from '../src/config/env.js';
import { connectDatabase, disconnectDatabase } from '../src/database/connection.js';
import * as models from '../src/models/index.js';

async function main() {
  loadEnv();
  await connectDatabase();
  for (const [name, Model] of Object.entries(models)) {
    if (typeof Model?.syncIndexes === 'function') {
      await Model.syncIndexes();
      console.log(`Synced indexes for ${name}`);
    }
  }
  await disconnectDatabase();
}

main().catch(async (err) => {
  console.error('Index creation failed:', err);
  await disconnectDatabase().catch(() => {});
  process.exit(1);
});
