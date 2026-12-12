import { User, Role, Session, MfaCredential, PasswordResetToken } from '../models/index.js';
import { hashPassword, validatePasswordStrength } from '../security/authentication/password.js';
import { generateRefreshToken, hashToken } from '../security/authentication/jwt.js';
import { recordAuditEvent } from './audit.service.js';
import { sendMail } from './mailer.service.js';
import { AUDIT_ACTIONS, ROLES, ALL_PERMISSIONS } from '../constants/index.js';
import { getEnv } from '../config/env.js';
import { normalizeIndianMobile, validateIndianMobile } from '../utils/indianValidators.js';
import {
  BadRequestError,
  ConflictError,
  NotFoundError,
  ValidationError,
} from '../utils/errors.js';

function sanitizeUser(u) {
  if (!u) return null;
  return {
    id: String(u._id),
    fullName: u.fullName,
    email: u.email,
    mobile: u.mobile,
    role: u.role,
    dataScope: u.dataScope,
    branchCode: u.branchCode,
    isActive: u.isActive,
    isActivated: u.isActivated,
    mfaEnrolled: u.mfaEnrolled,
    mustChangePassword: u.mustChangePassword,
    lastLoginAt: u.lastLoginAt,
    createdAt: u.createdAt,
    updatedAt: u.updatedAt,
  };
}

export async function listUsers({ search = '', role, isActive, page = 1, limit = 20 }) {
  const filter = {};
  if (role) filter.role = role;
  if (isActive !== undefined && isActive !== '') filter.isActive = isActive === 'true' || isActive === true;
  if (search) {
    const safe = String(search).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const normMob = normalizeIndianMobile(search);
    filter.$or = [
      { fullName: { $regex: safe, $options: 'i' } },
      { normalizedEmail: { $regex: safe, $options: 'i' } },
      { mobile: { $regex: safe, $options: 'i' } },
      ...(normMob ? [{ mobile: { $regex: normMob, $options: 'i' } }] : []),
    ];
  }
  const skip = (page - 1) * limit;
  const [rows, total] = await Promise.all([
    User.find(filter).sort({ createdAt: -1 }).skip(skip).limit(limit).select('-passwordHash').lean(),
    User.countDocuments(filter),
  ]);
  return { items: rows.map(sanitizeUser), total, page, limit };
}

export async function getUserById(id) {
  const user = await User.findById(id).select('-passwordHash').lean();
  if (!user) throw new NotFoundError('Employee account not found.');
  return sanitizeUser(user);
}

export async function createUser({ fullName, email, mobile = '', role, temporaryPassword = '', branchCode = 'HYD-HQ', isActive = true }, actor, req) {
  const normalizedEmail = String(email).trim().toLowerCase();
  const existing = await User.findOne({ normalizedEmail });
  if (existing) {
    throw new ConflictError('An employee account with this email already exists.');
  }

  let initialSecret = temporaryPassword;
  let mustChangePassword = true;
  if (initialSecret) {
    validatePasswordStrength(initialSecret);
  } else {
    // Generate secure unguessable placeholder password; user activates via reset/activation link
    initialSecret = `${generateRefreshToken().slice(0, 16)}A1!`;
  }

  let normalizedMobile = '';
  if (String(mobile || '').trim()) {
    const mobileCheck = validateIndianMobile(mobile);
    if (!mobileCheck.valid) {
      throw new ValidationError(mobileCheck.message);
    }
    normalizedMobile = mobileCheck.normalized;
  }

  const passwordHash = await hashPassword(initialSecret);
  const user = await User.create({
    fullName: String(fullName).trim(),
    email: normalizedEmail,
    normalizedEmail,
    mobile: normalizedMobile,
    role,
    branchCode,
    isActive: Boolean(isActive),
    isActivated: Boolean(temporaryPassword),
    mustChangePassword,
    passwordHash,
    mfaEnrolled: false,
    createdBy: actor.id,
    updatedBy: actor.id,
  });

  if (!temporaryPassword) {
    const rawToken = generateRefreshToken();
    await PasswordResetToken.create({
      userId: user._id,
      tokenHash: hashToken(rawToken),
      purpose: 'ACTIVATION',
      expiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000),
      createdBy: actor.id,
    });
    const env = getEnv();
    await sendMail({
      to: user.email,
      subject: 'RPRG Portal — Account Activation',
      text: `Activate your RPRG Portal account: ${env.APP_ORIGIN}/reset-password?token=${encodeURIComponent(rawToken)}`,
    });
  }

  await recordAuditEvent({
    actor,
    action: AUDIT_ACTIONS.USER_CREATE,
    resourceType: 'USER',
    resourceId: user._id,
    description: `Created employee account ${user.email} with role ${user.role}`,
    req,
  });

  return sanitizeUser(user);
}

async function assertNotLastActiveSuperAdmin(targetUser, nextRole, nextIsActive) {
  const isLeavingSuperAdmin =
    targetUser.role === ROLES.SUPER_ADMIN &&
    targetUser.isActive &&
    (nextRole !== ROLES.SUPER_ADMIN || nextIsActive === false);

  if (isLeavingSuperAdmin) {
    const otherActiveAdmins = await User.countDocuments({
      _id: { $ne: targetUser._id },
      role: ROLES.SUPER_ADMIN,
      isActive: true,
    });
    if (otherActiveAdmins === 0) {
      throw new BadRequestError('Cannot deactivate or demote the final active Super Administrator.');
    }
  }
}

export async function updateUser(id, updates, actor, req) {
  const user = await User.findById(id);
  if (!user) throw new NotFoundError('Employee account not found.');

  const nextRole = updates.role !== undefined ? updates.role : user.role;
  const nextActive = updates.isActive !== undefined ? updates.isActive : user.isActive;
  await assertNotLastActiveSuperAdmin(user, nextRole, nextActive);

  const roleChanged = updates.role !== undefined && updates.role !== user.role;

  if (updates.fullName !== undefined) user.fullName = String(updates.fullName).trim();
  if (updates.mobile !== undefined) {
    const trimmed = String(updates.mobile || '').trim();
    if (trimmed) {
      const mobileCheck = validateIndianMobile(trimmed);
      if (!mobileCheck.valid) {
        throw new ValidationError(mobileCheck.message);
      }
      user.mobile = mobileCheck.normalized;
    } else {
      user.mobile = '';
    }
  }
  if (updates.role !== undefined) user.role = updates.role;
  if (updates.dataScope !== undefined) user.dataScope = updates.dataScope;
  if (updates.branchCode !== undefined) user.branchCode = String(updates.branchCode).trim();
  if (updates.isActive !== undefined) user.isActive = Boolean(updates.isActive);
  user.updatedBy = actor.id;
  await user.save();

  if (!user.isActive) {
    await Session.updateMany(
      { userId: user._id, revokedAt: null },
      { revokedAt: new Date(), revokedReason: 'ACCOUNT_DEACTIVATED' }
    );
  }

  await recordAuditEvent({
    actor,
    action: roleChanged ? AUDIT_ACTIONS.PERMISSION_CHANGE : AUDIT_ACTIONS.USER_UPDATE,
    resourceType: 'USER',
    resourceId: user._id,
    description: `Updated employee ${user.email}${roleChanged ? ` (role changed to ${user.role})` : ''}`,
    changes: updates,
    req,
  });

  return sanitizeUser(user);
}

export async function deactivateUser(id, actor, req) {
  return updateUser(id, { isActive: false }, actor, req);
}

export async function activateUser(id, actor, req) {
  return updateUser(id, { isActive: true }, actor, req);
}

export async function revokeUserSessions(id, actor, req) {
  const user = await User.findById(id);
  if (!user) throw new NotFoundError('Employee account not found.');

  await Session.updateMany(
    { userId: user._id, revokedAt: null },
    { revokedAt: new Date(), revokedReason: 'ADMIN_REVOKED' }
  );

  await recordAuditEvent({
    actor,
    action: AUDIT_ACTIONS.USER_UPDATE,
    resourceType: 'USER',
    resourceId: user._id,
    description: `Revoked all active sessions for ${user.email}`,
    req,
  });
  return { revoked: true };
}

export async function resetUserMfa(id, actor, req) {
  const user = await User.findById(id);
  if (!user) throw new NotFoundError('Employee account not found.');

  await MfaCredential.deleteOne({ userId: user._id });
  user.mfaEnrolled = false;
  user.updatedBy = actor.id;
  await user.save();

  await Session.updateMany(
    { userId: user._id, revokedAt: null },
    { revokedAt: new Date(), revokedReason: 'MFA_RESET_BY_ADMIN' }
  );

  await recordAuditEvent({
    actor,
    action: AUDIT_ACTIONS.MFA_CHANGE,
    resourceType: 'USER',
    resourceId: user._id,
    description: `Reset MFA enrollment for ${user.email}`,
    req,
  });

  return { reset: true };
}

export async function listRoles() {
  return Role.find().sort({ name: 1 }).lean();
}

export function listAllPermissions() {
  return ALL_PERMISSIONS;
}
