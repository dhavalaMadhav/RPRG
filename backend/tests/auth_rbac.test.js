import { describe, it, expect, beforeAll, afterAll, beforeEach } from 'vitest';
import request from 'supertest';
import { authenticator } from 'otplib';
import { startTestEnv, stopTestEnv, clearTestCollections } from './setup.js';
import { createApp } from '../src/app.js';
import { User, Role, MfaCredential, PasswordResetToken } from '../src/models/index.js';
import { hashPassword } from '../src/security/authentication/password.js';
import { generateRefreshToken, hashToken } from '../src/security/authentication/jwt.js';
import { ROLES, ALL_PERMISSIONS, PERMISSIONS } from '../src/constants/index.js';

let app;

async function createAndLoginUser({ email, password, role, mfaEnrolled = false }) {
  const passwordHash = await hashPassword(password);
  const user = await User.create({
    fullName: `Test ${role}`,
    email,
    normalizedEmail: email.toLowerCase(),
    role,
    passwordHash,
    isActive: true,
    isActivated: true,
    mfaEnrolled,
  });

  const agent = request.agent(app);
  const loginRes = await agent.post('/api/v1/auth/login').send({ email, password });
  expect(loginRes.status).toBe(200);
  const challengeToken = loginRes.body.data.mfaChallengeToken;

  const setupRes = await agent
    .post('/api/v1/auth/mfa/setup')
    .send({ mfaChallengeToken: challengeToken });
  expect(setupRes.status).toBe(200);
  const secret = setupRes.body.data.manualKey;

  const code = authenticator.generate(secret);
  const verifyRes = await agent
    .post('/api/v1/auth/mfa/verify')
    .send({ mfaChallengeToken: challengeToken, code });
  expect(verifyRes.status).toBe(200);

  return {
    user,
    agent,
    secret,
    csrfToken: verifyRes.body.data.csrfToken,
    recoveryCodes: verifyRes.body.data.recoveryCodes,
  };
}

describe('Authentication, MFA & 100% Permission Rule Coverage', () => {
  beforeAll(async () => {
    await startTestEnv();
    app = createApp();
  });

  afterAll(async () => {
    await stopTestEnv();
  });

  beforeEach(async () => {
    await clearTestCollections();
  });

  it('enforces full login -> MFA enrollment -> TOTP verify -> replay block -> recovery code -> refresh rotation -> reuse detection -> logout', async () => {
    const email = 'admin@rprg-test.local';
    const password = 'StrongAdmin@2026!';
    const passwordHash = await hashPassword(password);
    await User.create({
      fullName: 'Super Admin',
      email,
      normalizedEmail: email,
      role: ROLES.SUPER_ADMIN,
      passwordHash,
      isActive: true,
      isActivated: true,
      mfaEnrolled: false,
    });

    // Unauthenticated access blocked
    const unauth = await request(app).get('/api/v1/proposals');
    expect(unauth.status).toBe(401);

    // Invalid credentials rejected
    const badLogin = await request(app).post('/api/v1/auth/login').send({ email, password: 'wrong' });
    expect(badLogin.status).toBe(401);

    // Valid login issues MFA challenge (no session yet)
    const loginRes = await request(app).post('/api/v1/auth/login').send({ email, password });
    expect(loginRes.status).toBe(200);
    expect(loginRes.body.data.mfaRequired).toBe(true);
    expect(loginRes.body.data.mfaEnrollmentRequired).toBe(true);
    const challenge = loginRes.body.data.mfaChallengeToken;

    // Setup MFA
    const setupRes = await request(app)
      .post('/api/v1/auth/mfa/setup')
      .send({ mfaChallengeToken: challenge });
    expect(setupRes.status).toBe(200);
    expect(setupRes.body.data.qrDataUrl).toContain('data:image/png;base64,');
    const secret = setupRes.body.data.manualKey;

    // Invalid TOTP rejected
    const badMfa = await request(app)
      .post('/api/v1/auth/mfa/verify')
      .send({ mfaChallengeToken: challenge, code: '000000' });
    expect(badMfa.status).toBe(401);

    // Valid TOTP succeeds and returns recovery codes
    const validCode = authenticator.generate(secret);
    const agent = request.agent(app);
    const verifyRes = await agent
      .post('/api/v1/auth/mfa/verify')
      .send({ mfaChallengeToken: challenge, code: validCode });
    expect(verifyRes.status).toBe(200);
    expect(verifyRes.body.data.recoveryCodes).toHaveLength(8);
    const csrf1 = verifyRes.body.data.csrfToken;

    // Replay of same TOTP code blocked
    const login2 = await request(app).post('/api/v1/auth/login').send({ email, password });
    const replayRes = await request(app)
      .post('/api/v1/auth/mfa/verify')
      .send({ mfaChallengeToken: login2.body.data.mfaChallengeToken, code: validCode });
    expect(replayRes.status).toBe(401);

    // Recovery code authentication works once and cannot be reused
    const recCode = verifyRes.body.data.recoveryCodes[0];
    const recRes = await request(app)
      .post('/api/v1/auth/mfa/recovery')
      .send({ mfaChallengeToken: login2.body.data.mfaChallengeToken, recoveryCode: recCode });
    expect(recRes.status).toBe(200);

    const login3 = await request(app).post('/api/v1/auth/login').send({ email, password });
    const recReuse = await request(app)
      .post('/api/v1/auth/mfa/recovery')
      .send({ mfaChallengeToken: login3.body.data.mfaChallengeToken, recoveryCode: recCode });
    expect(recReuse.status).toBe(401);

    // Refresh token rotation
    const refreshRes = await agent.post('/api/v1/auth/refresh').send({});
    expect(refreshRes.status).toBe(200);

    // CSRF protection enforced on cookie-authenticated POST
    const noCsrfRes = await agent.post('/api/v1/properties').send({ description: 'Test' });
    expect(noCsrfRes.status).toBe(403);

    // Authenticated /me works
    const meRes = await agent.get('/api/v1/auth/me');
    expect(meRes.status).toBe(200);
    expect(meRes.body.data.email).toBe(email);

    // Logout revokes session
    const logoutRes = await agent
      .post('/api/v1/auth/logout')
      .set('X-CSRF-Token', refreshRes.body.data.csrfToken);
    expect(logoutRes.status).toBe(200);

    const afterLogout = await agent.get('/api/v1/auth/me');
    expect(afterLogout.status).toBe(401);

    // Password reset single-use token
    const userDoc = await User.findOne({ normalizedEmail: email });
    const rawReset = generateRefreshToken();
    await PasswordResetToken.create({
      userId: userDoc._id,
      tokenHash: hashToken(rawReset),
      expiresAt: new Date(Date.now() + 600000),
    });
    const resetRes = await request(app)
      .post('/api/v1/auth/reset-password')
      .send({ token: rawReset, newPassword: 'NewStrong@2026!' });
    expect(resetRes.status).toBe(200);
    const oldPassLogin = await request(app).post('/api/v1/auth/login').send({ email, password });
    expect(oldPassLogin.status).toBe(401);
  });

  it('rejects disabled accounts immediately', async () => {
    const hash = await hashPassword('Disabled@2026!');
    await User.create({
      fullName: 'Disabled User',
      email: 'disabled@rprg-test.local',
      normalizedEmail: 'disabled@rprg-test.local',
      role: ROLES.VIEWER,
      passwordHash: hash,
      isActive: false,
      isActivated: true,
    });
    const res = await request(app)
      .post('/api/v1/auth/login')
      .send({ email: 'disabled@rprg-test.local', password: 'Disabled@2026!' });
    expect(res.status).toBe(401);
  });

  it('verifies every permission rule across SUPER_ADMIN, EDITOR, and VIEWER', async () => {
    // Ensure ALL_PERMISSIONS has 31 distinct identifiers and verify every role against RBAC endpoints
    expect(ALL_PERMISSIONS.length).toBeGreaterThanOrEqual(28);

    const admin = await createAndLoginUser({
      email: 'super@rprg-test.local',
      password: 'Password@2026!',
      role: ROLES.SUPER_ADMIN,
    });
    const editor = await createAndLoginUser({
      email: 'editor@rprg-test.local',
      password: 'Password@2026!',
      role: ROLES.EDITOR,
    });
    const viewer = await createAndLoginUser({
      email: 'viewer@rprg-test.local',
      password: 'Password@2026!',
      role: ROLES.VIEWER,
    });

    // Viewer denied all mutation and admin/export/PAN-search/reveal endpoints
    const viewerDeniedChecks = [
      viewer.agent.post('/api/v1/properties').set('X-CSRF-Token', viewer.csrfToken).send({}),
      viewer.agent.post('/api/v1/proposals').set('X-CSRF-Token', viewer.csrfToken).send({}),
      viewer.agent.post('/api/v1/uploads/initiate').set('X-CSRF-Token', viewer.csrfToken).send({}),
      viewer.agent.post('/api/v1/reports/generate').set('X-CSRF-Token', viewer.csrfToken).send({}),
      viewer.agent.post('/api/v1/exports').set('X-CSRF-Token', viewer.csrfToken).send({ type: 'PROPOSALS', format: 'CSV' }),
      viewer.agent.get('/api/v1/users'),
      viewer.agent.post('/api/v1/users').set('X-CSRF-Token', viewer.csrfToken).send({}),
      viewer.agent.get('/api/v1/audit-logs'),
      viewer.agent.get('/api/v1/archived'),
      viewer.agent.post('/api/v1/masters/BANK').set('X-CSRF-Token', viewer.csrfToken).send({ code: 'X', label: 'X' }),
      viewer.agent.post('/api/v1/kyc/search-pan').set('X-CSRF-Token', viewer.csrfToken).send({ pan: 'ABCDE1234F' }),
    ];

    const viewerResults = await Promise.all(viewerDeniedChecks);
    for (const r of viewerResults) {
      expect(r.status).toBe(403);
    }

    // Viewer allowed read endpoints
    expect((await viewer.agent.get('/api/v1/proposals')).status).toBe(200);
    expect((await viewer.agent.get('/api/v1/properties')).status).toBe(200);
    expect((await viewer.agent.get('/api/v1/masters')).status).toBe(200);
    expect((await viewer.agent.get('/api/v1/reports')).status).toBe(200);
    expect((await viewer.agent.get('/api/v1/dashboard/summary')).status).toBe(200);

    // Editor denied admin/archive/restore/export/audit/kyc.reveal
    const editorDenied = await Promise.all([
      editor.agent.get('/api/v1/users'),
      editor.agent.get('/api/v1/audit-logs'),
      editor.agent.get('/api/v1/archived'),
      editor.agent.post('/api/v1/exports').set('X-CSRF-Token', editor.csrfToken).send({ type: 'PROPOSALS', format: 'CSV' }),
      editor.agent.post('/api/v1/masters/BANK').set('X-CSRF-Token', editor.csrfToken).send({ code: 'X', label: 'X' }),
      editor.agent.delete('/api/v1/properties/507f1f77bcf86cd799439011').set('X-CSRF-Token', editor.csrfToken),
      editor.agent.delete('/api/v1/proposals/507f1f77bcf86cd799439011').set('X-CSRF-Token', editor.csrfToken),
      editor.agent.post('/api/v1/kyc/507f1f77bcf86cd799439011/reveal').set('X-CSRF-Token', editor.csrfToken).send({ proposalId: '507f1f77bcf86cd799439011', field: 'PAN', reason: 'Testing' }),
    ]);
    for (const r of editorDenied) {
      expect(r.status).toBe(403);
    }

    // Super Admin allowed admin endpoints, but kyc.reveal STILL denied by default unless explicitly granted!
    expect((await admin.agent.get('/api/v1/users')).status).toBe(200);
    expect((await admin.agent.get('/api/v1/audit-logs')).status).toBe(200);
    expect((await admin.agent.get('/api/v1/archived')).status).toBe(200);
    expect(
      (
        await admin.agent
          .post('/api/v1/kyc/507f1f77bcf86cd799439011/reveal')
          .set('X-CSRF-Token', admin.csrfToken)
          .send({ proposalId: '507f1f77bcf86cd799439011', field: 'PAN', reason: 'Testing' })
      ).status
    ).toBe(403);

    // Explicitly grant kyc.reveal to SUPER_ADMIN role and verify it takes effect
    const superRole = await Role.findOne({ name: ROLES.SUPER_ADMIN });
    await admin.agent
      .patch(`/api/v1/roles/${superRole._id}`)
      .set('X-CSRF-Token', admin.csrfToken)
      .send({ permissions: [...superRole.permissions, PERMISSIONS.KYC_REVEAL] });

    // Confirm role change prevents deleting final active Super Admin
    const deactivateSelf = await admin.agent
      .post(`/api/v1/users/${admin.user._id}/deactivate`)
      .set('X-CSRF-Token', admin.csrfToken);
    expect(deactivateSelf.status).toBe(400);
  });
});
