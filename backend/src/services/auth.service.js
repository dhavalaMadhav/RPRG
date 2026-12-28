import { v4 as uuidv4 } from 'uuid';
import { User, Session, MfaCredential, PasswordResetToken, Role } from '../models/index.js';
import { verifyPassword, hashPassword, validatePasswordStrength } from '../security/authentication/password.js';
import {
  signAccessToken,
  // MFA temporarily disabled for simple sign-in:
  // signMfaChallengeToken,
  verifyMfaChallengeToken,
  generateRefreshToken,
  hashToken,
  generateCsrfToken,
} from '../security/authentication/jwt.js';
import {
  generateTotpSecret,
  generateMfaQrDataUrl,
  verifyTotpCode,
  encryptMfaSecret,
  decryptMfaSecret,
  generateRecoveryCodes,
  consumeRecoveryCode,
} from '../security/authentication/mfa.js';
import { getDefaultPermissionsForRole } from '../security/permissions/rbac.js';
import { recordAuditEvent } from './audit.service.js';
import { sendMail } from './mailer.service.js';
import { AUDIT_ACTIONS } from '../constants/index.js';
import { AuthenticationError, BadRequestError, ForbiddenError } from '../utils/errors.js';
import { getEnv } from '../config/env.js';

const MAX_FAILED_LOGINS = 5;
const LOCK_DURATION_MS = 15 * 60 * 1000;
const REFRESH_TTL_MS = 7 * 24 * 60 * 60 * 1000;

function resolveCookieOptions(req) {
  const env = getEnv();
  const forwardedProto = String(req?.headers?.['x-forwarded-proto'] || '')
    .split(',')[0]
    .trim()
    .toLowerCase();
  const forwardedHost = String(req?.headers?.['x-forwarded-host'] || '')
    .split(',')[0]
    .trim()
    .toLowerCase();
  const origin = String(req?.headers?.origin || '').trim().toLowerCase();
  const isHttps =
    env.NODE_ENV === 'production' ||
    Boolean(req?.secure) ||
    forwardedProto === 'https' ||
    origin.startsWith('https://');
  const host = String(req?.get?.('host') || req?.headers?.host || '').toLowerCase();
  const effectiveHost = forwardedHost || host;
  const isCrossOrigin = Boolean(origin && effectiveHost && !origin.endsWith(`://${effectiveHost}`));

  return {
    secure: isHttps,
    // Same-origin proxy requests use Lax; true cross-site HTTPS requests require SameSite=None
    sameSite: isHttps && isCrossOrigin ? 'none' : 'lax',
  };
}

export function setAuthCookies(res, { accessToken, refreshToken, csrfToken }, req = null) {
  const { secure, sameSite } = resolveCookieOptions(req);

  res.cookie('rprg_access', accessToken, {
    httpOnly: true,
    secure,
    sameSite,
    maxAge: 15 * 60 * 1000,
    path: '/',
  });

  res.cookie('rprg_refresh', refreshToken, {
    httpOnly: true,
    secure,
    sameSite,
    maxAge: REFRESH_TTL_MS,
    path: '/api/v1/auth',
  });

  res.cookie('rprg_csrf', csrfToken, {
    httpOnly: false,
    secure,
    sameSite,
    maxAge: REFRESH_TTL_MS,
    path: '/',
  });
}

export function clearAuthCookies(res, req = null) {
  const { secure, sameSite } = resolveCookieOptions(req);
  res.clearCookie('rprg_access', { path: '/', secure, sameSite });
  res.clearCookie('rprg_refresh', { path: '/api/v1/auth', secure, sameSite });
  res.clearCookie('rprg_csrf', { path: '/', secure, sameSite });
}

async function getRolePermissions(roleName) {
  const roleDoc = await Role.findOne({ name: roleName }).lean();
  return roleDoc?.permissions?.length ? roleDoc.permissions : getDefaultPermissionsForRole(roleName);
}

async function createSessionForUser(user, req) {
  const refreshToken = generateRefreshToken();
  const refreshTokenHash = hashToken(refreshToken);
  const tokenFamily = uuidv4();
  const expiresAt = new Date(Date.now() + REFRESH_TTL_MS);

  const session = await Session.create({
    userId: user._id,
    refreshTokenHash,
    tokenFamily,
    userAgent: req?.headers?.['user-agent'] ? String(req.headers['user-agent']).slice(0, 250) : '',
    ipAddress: req?.ip || '',
    mfaVerifiedAt: new Date(),
    lastStepUpAt: new Date(),
    expiresAt,
  });

  const permissions = await getRolePermissions(user.role);
  const accessToken = signAccessToken({
    sub: String(user._id),
    sid: String(session._id),
    role: user.role,
  });
  const csrfToken = generateCsrfToken();

  return {
    accessToken,
    refreshToken,
    csrfToken,
    session,
    user: {
      id: String(user._id),
      fullName: user.fullName,
      email: user.email,
      mobile: user.mobile,
      role: user.role,
      permissions,
      mustChangePassword: Boolean(user.mustChangePassword),
      mfaEnrolled: Boolean(user.mfaEnrolled),
      preferences: user.preferences,
    },
  };
}

export async function loginStepOne({ email, password }, req) {
  const normalizedEmail = String(email).trim().toLowerCase();
  const user = await User.findOne({ normalizedEmail });

  if (!user) {
    await recordAuditEvent({
      action: AUDIT_ACTIONS.LOGIN_FAILURE,
      resourceType: 'AUTH',
      description: `Failed login attempt for unrecognized email`,
      result: 'FAILURE',
      req,
    });
    throw new AuthenticationError('Invalid email address or password.', 'INVALID_CREDENTIALS');
  }

  if (user.lockedUntil && user.lockedUntil > new Date()) {
    await recordAuditEvent({
      actor: user,
      action: AUDIT_ACTIONS.LOGIN_FAILURE,
      resourceType: 'AUTH',
      resourceId: user._id,
      description: 'Login blocked due to temporary account lockout',
      result: 'DENIED',
      req,
    });
    throw new AuthenticationError(
      'Account is temporarily locked due to repeated failed attempts. Try again later.',
      'ACCOUNT_LOCKED'
    );
  }

  if (!user.isActive || !user.isActivated) {
    await recordAuditEvent({
      actor: user,
      action: AUDIT_ACTIONS.LOGIN_FAILURE,
      resourceType: 'AUTH',
      resourceId: user._id,
      description: 'Login attempt on deactivated or unactivated account',
      result: 'DENIED',
      req,
    });
    throw new AuthenticationError('Invalid email address or password.', 'ACCOUNT_DISABLED');
  }

  const passwordValid = await verifyPassword(user.passwordHash, password);
  if (!passwordValid) {
    user.failedLoginAttempts += 1;
    if (user.failedLoginAttempts >= MAX_FAILED_LOGINS) {
      user.lockedUntil = new Date(Date.now() + LOCK_DURATION_MS);
    }
    await user.save();

    await recordAuditEvent({
      actor: user,
      action: AUDIT_ACTIONS.LOGIN_FAILURE,
      resourceType: 'AUTH',
      resourceId: user._id,
      description: 'Failed password verification',
      result: 'FAILURE',
      req,
    });
    throw new AuthenticationError('Invalid email address or password.', 'INVALID_CREDENTIALS');
  }

  user.failedLoginAttempts = 0;
  user.lockedUntil = null;
  // MFA temporarily disabled — complete simple sign-in directly and issue session
  user.lastLoginAt = new Date();
  user.lastLoginIp = req?.ip || '';
  await user.save();

  const sessionResult = await createSessionForUser(user, req);

  await recordAuditEvent({
    actor: user,
    action: AUDIT_ACTIONS.LOGIN,
    resourceType: 'AUTH',
    resourceId: user._id,
    description: 'Completed password sign-in (MFA temporarily disabled)',
    req,
  });

  return {
    mfaRequired: false,
    ...sessionResult,
  };

  /* MFA temporarily disabled:
  await user.save();

  const mfaChallengeToken = signMfaChallengeToken({
    sub: String(user._id),
    mfaEnrolled: Boolean(user.mfaEnrolled),
  });

  return {
    mfaRequired: true,
    mfaEnrollmentRequired: !user.mfaEnrolled,
    mfaChallengeToken,
    user: {
      email: user.email,
      fullName: user.fullName,
      role: user.role,
    },
  };
  */
}

export async function setupMfa({ challengeToken, userId = null }, req) {
  let targetUserId = userId;
  if (challengeToken) {
    let decoded;
    try {
      decoded = verifyMfaChallengeToken(challengeToken);
    } catch {
      throw new AuthenticationError('MFA challenge has expired. Please sign in again.', 'MFA_CHALLENGE_EXPIRED');
    }
    targetUserId = decoded.sub;
  }

  if (!targetUserId) {
    throw new AuthenticationError('Valid authentication or enrollment challenge required.');
  }

  const user = await User.findById(targetUserId);
  if (!user || !user.isActive) {
    throw new AuthenticationError('Account unavailable.');
  }

  // Prevent re-enrolling over an already verified MFA credential via public challenge token
  const existing = await MfaCredential.findOne({ userId: user._id });
  if (challengeToken && existing?.isVerified && user.mfaEnrolled) {
    throw new ForbiddenError('MFA is already enrolled for this account.');
  }

  const secret = generateTotpSecret();
  const encryptedSecret = await encryptMfaSecret(secret);
  const { otpauth, qrDataUrl } = await generateMfaQrDataUrl({ email: user.email, secret });

  await MfaCredential.findOneAndUpdate(
    { userId: user._id },
    {
      userId: user._id,
      encryptedSecret,
      isVerified: false,
      failedAttempts: 0,
      lockedUntil: null,
    },
    { upsert: true, new: true }
  );

  await recordAuditEvent({
    actor: user,
    action: AUDIT_ACTIONS.MFA_CHANGE,
    resourceType: 'MFA',
    resourceId: user._id,
    description: 'Initiated MFA enrollment setup',
    req,
  });

  return {
    qrDataUrl,
    manualKey: secret,
    otpauthUri: otpauth,
  };
}

export async function verifyMfaLogin({ challengeToken, code }, req) {
  let decoded;
  try {
    decoded = verifyMfaChallengeToken(challengeToken);
  } catch {
    throw new AuthenticationError('MFA challenge has expired. Please sign in again.', 'MFA_CHALLENGE_EXPIRED');
  }

  const user = await User.findById(decoded.sub);
  if (!user || !user.isActive) {
    throw new AuthenticationError('Account unavailable.');
  }

  const mfa = await MfaCredential.findOne({ userId: user._id });
  if (!mfa) {
    throw new BadRequestError('MFA is not set up. Please complete MFA enrollment first.');
  }

  if (mfa.lockedUntil && mfa.lockedUntil > new Date()) {
    throw new AuthenticationError('MFA temporarily locked due to failed attempts. Try again later.');
  }

  const secret = await decryptMfaSecret(mfa.encryptedSecret);
  const codeHash = hashToken(`${user._id}:${String(code).trim()}`);
  if (
    mfa.lastUsedTotpCodeHash === codeHash &&
    mfa.lastUsedTotpAt &&
    Date.now() - mfa.lastUsedTotpAt.getTime() < 90 * 1000
  ) {
    throw new AuthenticationError('This MFA code was already used. Wait for the next code.', 'MFA_REPLAY');
  }

  const valid = verifyTotpCode({ secret, code });
  if (!valid) {
    mfa.failedAttempts += 1;
    if (mfa.failedAttempts >= 5) {
      mfa.lockedUntil = new Date(Date.now() + 10 * 60 * 1000);
    }
    await mfa.save();

    await recordAuditEvent({
      actor: user,
      action: AUDIT_ACTIONS.LOGIN_FAILURE,
      resourceType: 'MFA',
      resourceId: user._id,
      description: 'Invalid TOTP MFA code',
      result: 'FAILURE',
      req,
    });
    throw new AuthenticationError('Invalid verification code.', 'INVALID_MFA_CODE');
  }

  let recoveryCodes = null;
  if (!mfa.isVerified || !user.mfaEnrolled) {
    const generated = await generateRecoveryCodes(8);
    mfa.recoveryCodes = generated.hashedCodes;
    mfa.isVerified = true;
    mfa.enrolledAt = new Date();
    user.mfaEnrolled = true;
    recoveryCodes = generated.plainCodes;
  }

  mfa.failedAttempts = 0;
  mfa.lockedUntil = null;
  mfa.lastUsedTotpCodeHash = codeHash;
  mfa.lastUsedTotpAt = new Date();
  await mfa.save();

  user.lastLoginAt = new Date();
  user.lastLoginIp = req?.ip || '';
  await user.save();

  const sessionResult = await createSessionForUser(user, req);

  await recordAuditEvent({
    actor: user,
    action: AUDIT_ACTIONS.LOGIN,
    resourceType: 'AUTH',
    resourceId: user._id,
    description: 'Completed MFA login',
    req,
  });

  return {
    ...sessionResult,
    recoveryCodes,
  };
}

export async function verifyMfaRecovery({ challengeToken, recoveryCode }, req) {
  let decoded;
  try {
    decoded = verifyMfaChallengeToken(challengeToken);
  } catch {
    throw new AuthenticationError('MFA challenge has expired. Please sign in again.');
  }

  const user = await User.findById(decoded.sub);
  if (!user || !user.isActive) {
    throw new AuthenticationError('Account unavailable.');
  }

  const mfa = await MfaCredential.findOne({ userId: user._id });
  if (!mfa || !mfa.isVerified) {
    throw new BadRequestError('MFA recovery is not available for this account.');
  }

  const idx = await consumeRecoveryCode(mfa.recoveryCodes, recoveryCode);
  if (idx === -1) {
    await recordAuditEvent({
      actor: user,
      action: AUDIT_ACTIONS.LOGIN_FAILURE,
      resourceType: 'MFA',
      resourceId: user._id,
      description: 'Invalid MFA recovery code attempt',
      result: 'FAILURE',
      req,
    });
    throw new AuthenticationError('Invalid or already used recovery code.');
  }

  mfa.recoveryCodes[idx].usedAt = new Date();
  await mfa.save();

  user.lastLoginAt = new Date();
  user.lastLoginIp = req?.ip || '';
  await user.save();

  const sessionResult = await createSessionForUser(user, req);

  await recordAuditEvent({
    actor: user,
    action: AUDIT_ACTIONS.LOGIN,
    resourceType: 'AUTH',
    resourceId: user._id,
    description: 'Authenticated using single-use MFA recovery code',
    req,
  });

  return sessionResult;
}

export async function refreshSession(refreshToken, req) {
  if (!refreshToken) {
    throw new AuthenticationError('Refresh token missing.');
  }

  const tokenHash = hashToken(refreshToken);
  const existing = await Session.findOne({ refreshTokenHash: tokenHash });

  if (!existing) {
    throw new AuthenticationError('Invalid refresh session.');
  }

  // Token reuse detection: if an already-revoked token is replayed, revoke the whole family
  if (existing.revokedAt) {
    await Session.updateMany(
      { tokenFamily: existing.tokenFamily, revokedAt: null },
      { revokedAt: new Date(), revokedReason: 'REFRESH_TOKEN_REUSE_DETECTED' }
    );
    throw new AuthenticationError('Session security alert: please sign in again.', 'TOKEN_REUSE');
  }

  if (existing.expiresAt <= new Date()) {
    throw new AuthenticationError('Refresh token expired.');
  }

  const user = await User.findById(existing.userId);
  if (!user || !user.isActive || !user.isActivated) {
    throw new AuthenticationError('Account is inactive.');
  }

  // Rotate refresh token
  existing.revokedAt = new Date();
  existing.revokedReason = 'ROTATED';
  await existing.save();

  const newRefreshToken = generateRefreshToken();
  const newSession = await Session.create({
    userId: user._id,
    refreshTokenHash: hashToken(newRefreshToken),
    tokenFamily: existing.tokenFamily,
    userAgent: req?.headers?.['user-agent'] ? String(req.headers['user-agent']).slice(0, 250) : existing.userAgent,
    ipAddress: req?.ip || existing.ipAddress,
    mfaVerifiedAt: existing.mfaVerifiedAt,
    lastStepUpAt: existing.lastStepUpAt,
    expiresAt: new Date(Date.now() + REFRESH_TTL_MS),
  });

  const permissions = await getRolePermissions(user.role);
  const accessToken = signAccessToken({
    sub: String(user._id),
    sid: String(newSession._id),
    role: user.role,
  });
  const csrfToken = generateCsrfToken();

  return {
    accessToken,
    refreshToken: newRefreshToken,
    csrfToken,
    user: {
      id: String(user._id),
      fullName: user.fullName,
      email: user.email,
      mobile: user.mobile,
      role: user.role,
      permissions,
      mustChangePassword: Boolean(user.mustChangePassword),
      mfaEnrolled: Boolean(user.mfaEnrolled),
      preferences: user.preferences,
    },
  };
}

export async function logoutSession({ sessionId, user }, req) {
  if (sessionId) {
    await Session.findByIdAndUpdate(sessionId, {
      revokedAt: new Date(),
      revokedReason: 'USER_LOGOUT',
    });
  }
  await recordAuditEvent({
    actor: user,
    action: AUDIT_ACTIONS.LOGOUT,
    resourceType: 'AUTH',
    resourceId: user?.id,
    description: 'Signed out of active session',
    req,
  });
}

export async function logoutAllSessions({ userId, user }, req) {
  await Session.updateMany(
    { userId, revokedAt: null },
    { revokedAt: new Date(), revokedReason: 'LOGOUT_ALL_DEVICES' }
  );
  await recordAuditEvent({
    actor: user,
    action: AUDIT_ACTIONS.LOGOUT,
    resourceType: 'AUTH',
    resourceId: userId,
    description: 'Revoked all active sessions',
    req,
  });
}

export async function changePassword({ userId, currentPassword, newPassword, actor }, req) {
  const user = await User.findById(userId);
  if (!user) throw new AuthenticationError('User not found.');

  const valid = await verifyPassword(user.passwordHash, currentPassword);
  if (!valid) {
    throw new AuthenticationError('Current password is incorrect.', 'INVALID_PASSWORD');
  }

  validatePasswordStrength(newPassword);
  user.passwordHash = await hashPassword(newPassword);
  user.mustChangePassword = false;
  user.passwordChangedAt = new Date();
  await user.save();

  // Invalidate other sessions upon credential change
  await Session.updateMany(
    { userId: user._id, _id: { $ne: actor?.sessionId }, revokedAt: null },
    { revokedAt: new Date(), revokedReason: 'PASSWORD_CHANGED' }
  );

  await recordAuditEvent({
    actor,
    action: AUDIT_ACTIONS.USER_UPDATE,
    resourceType: 'USER',
    resourceId: user._id,
    description: 'Changed account password',
    req,
  });
}

export async function requestPasswordReset({ email }, req) {
  const normalizedEmail = String(email).trim().toLowerCase();
  const user = await User.findOne({ normalizedEmail });

  if (user && user.isActive) {
    const rawToken = generateRefreshToken();
    await PasswordResetToken.create({
      userId: user._id,
      tokenHash: hashToken(rawToken),
      purpose: 'RESET',
      expiresAt: new Date(Date.now() + 30 * 60 * 1000),
    });

    const env = getEnv();
    const resetLink = `${env.APP_ORIGIN}/reset-password?token=${encodeURIComponent(rawToken)}`;
    await sendMail({
      to: user.email,
      subject: 'RPRG Portal — Password Reset Request',
      text: `Use this single-use link (valid for 30 minutes) to reset your password: ${resetLink}`,
    });

    await recordAuditEvent({
      actor: user,
      action: AUDIT_ACTIONS.USER_UPDATE,
      resourceType: 'AUTH',
      resourceId: user._id,
      description: 'Requested password reset token',
      req,
    });
  }

  // Always return a generic response to prevent account enumeration
  return {
    message:
      'If an active account matches that email address, password reset instructions have been processed. Contact an administrator if SMTP is not configured.',
  };
}

export async function resetPasswordWithToken({ token, newPassword }, req) {
  const tokenHash = hashToken(token);
  const record = await PasswordResetToken.findOne({
    tokenHash,
    usedAt: null,
    expiresAt: { $gt: new Date() },
  });

  if (!record) {
    throw new BadRequestError('Password reset token is invalid or has expired.');
  }

  validatePasswordStrength(newPassword);
  const user = await User.findById(record.userId);
  if (!user || !user.isActive) {
    throw new BadRequestError('Account is unavailable.');
  }

  user.passwordHash = await hashPassword(newPassword);
  user.mustChangePassword = false;
  user.isActivated = true;
  user.passwordChangedAt = new Date();
  user.failedLoginAttempts = 0;
  user.lockedUntil = null;
  await user.save();

  record.usedAt = new Date();
  await record.save();

  await Session.updateMany(
    { userId: user._id, revokedAt: null },
    { revokedAt: new Date(), revokedReason: 'PASSWORD_RESET' }
  );

  await recordAuditEvent({
    actor: user,
    action: AUDIT_ACTIONS.USER_UPDATE,
    resourceType: 'AUTH',
    resourceId: user._id,
    description: 'Completed password reset via single-use token',
    req,
  });
}

export async function verifyStepUpMfa({ userId, sessionId, code }) {
  const mfa = await MfaCredential.findOne({ userId, isVerified: true });
  if (!mfa) {
    throw new BadRequestError('MFA credential not found.');
  }
  const secret = await decryptMfaSecret(mfa.encryptedSecret);
  if (!verifyTotpCode({ secret, code })) {
    throw new AuthenticationError('Invalid MFA verification code.', 'INVALID_MFA_CODE');
  }
  await Session.findByIdAndUpdate(sessionId, { lastStepUpAt: new Date() });
  return true;
}

export async function regenerateRecoveryCodes({ userId, actor }, req) {
  const mfa = await MfaCredential.findOne({ userId, isVerified: true });
  if (!mfa) {
    throw new BadRequestError('MFA is not yet enrolled.');
  }
  const { plainCodes, hashedCodes } = await generateRecoveryCodes(8);
  mfa.recoveryCodes = hashedCodes;
  await mfa.save();

  await recordAuditEvent({
    actor,
    action: AUDIT_ACTIONS.MFA_CHANGE,
    resourceType: 'MFA',
    resourceId: userId,
    description: 'Regenerated MFA recovery codes',
    req,
  });

  return plainCodes;
}
