import { loadEnv } from '../src/config/env.js';
import { connectDatabase, disconnectDatabase } from '../src/database/connection.js';
import { User } from '../src/models/index.js';
import { ensureSystemDefaults } from '../src/services/master.service.js';
import { hashPassword, validatePasswordStrength } from '../src/security/authentication/password.js';
import { recordAuditEvent } from '../src/services/audit.service.js';
import { AUDIT_ACTIONS, ROLES } from '../src/constants/index.js';

async function main() {
  loadEnv();
  const email = process.env.INITIAL_ADMIN_EMAIL?.trim().toLowerCase();
  const password = process.env.INITIAL_ADMIN_PASSWORD;
  const fullName = process.env.INITIAL_ADMIN_NAME?.trim() || 'Initial Super Administrator';

  if (!email || !password) {
    console.error(
      'INITIAL_ADMIN_EMAIL and INITIAL_ADMIN_PASSWORD must be provided in backend/.env or environment variables.'
    );
    process.exit(1);
  }

  validatePasswordStrength(password);
  await connectDatabase();
  await ensureSystemDefaults();

  const existing = await User.findOne({ normalizedEmail: email });
  if (existing) {
    console.log(`Administrator account already exists for ${email}. Skipping without overwriting.`);
    await disconnectDatabase();
    return;
  }

  const passwordHash = await hashPassword(password);
  const admin = await User.create({
    fullName,
    email,
    normalizedEmail: email,
    role: ROLES.SUPER_ADMIN,
    passwordHash,
    isActive: true,
    isActivated: true,
    mustChangePassword: false,
    mfaEnrolled: false,
  });

  await recordAuditEvent({
    actor: { id: admin._id, fullName: admin.fullName, role: admin.role },
    action: AUDIT_ACTIONS.USER_CREATE,
    resourceType: 'USER',
    resourceId: admin._id,
    description: `Bootstrapped initial Super Administrator (${admin.email})`,
  });

  console.log(`Initial Super Administrator created: ${admin.email}. Complete MFA enrollment on first sign-in.`);
  await disconnectDatabase();
}

main().catch(async (err) => {
  console.error('Bootstrap failed:', err.message);
  if (Array.isArray(err.details) && err.details.length > 0) {
    for (const d of err.details) {
      console.error(' -', d);
    }
  }
  await disconnectDatabase().catch(() => {});
  process.exit(1);
});
