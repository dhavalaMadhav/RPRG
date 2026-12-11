import { loadEnv } from '../src/config/env.js';
import { connectDatabase, disconnectDatabase } from '../src/database/connection.js';
import { SchemaMigration } from '../src/models/index.js';
import { ensureSystemDefaults } from '../src/services/master.service.js';

const MIGRATIONS = [
  {
    name: '001_initial_system_defaults',
    async up() {
      await ensureSystemDefaults();
    },
  },
];

async function main() {
  loadEnv();
  await connectDatabase();

  for (const m of MIGRATIONS) {
    const already = await SchemaMigration.findOne({ name: m.name });
    if (already) {
      console.log(`Migration already applied: ${m.name}`);
      continue;
    }
    await m.up();
    await SchemaMigration.create({ name: m.name });
    console.log(`Applied migration: ${m.name}`);
  }

  await disconnectDatabase();
}

main().catch(async (err) => {
  console.error('Migration failed:', err);
  await disconnectDatabase().catch(() => {});
  process.exit(1);
});
