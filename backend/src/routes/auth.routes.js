import { Router } from 'express';
import { z } from 'zod';
import {
  loginStepOne,
  // MFA temporarily disabled:
  // setupMfa,
  // verifyMfaLogin,
  // verifyMfaRecovery,
  refreshSession,
  logoutSession,
  logoutAllSessions,
  changePassword,
  requestPasswordReset,
  resetPasswordWithToken,
  // verifyStepUpMfa,
  // regenerateRecoveryCodes,
  setAuthCookies,
  clearAuthCookies,
} from '../services/auth.service.js';
import { Session, User } from '../models/index.js';
import { authenticate } from '../middleware/auth.middleware.js';
import { validateRequest } from '../middleware/validate.middleware.js';
import { authRateLimiter /* , mfaRateLimiter */ } from '../middleware/rateLimit.middleware.js';
import { sendSuccess } from '../utils/response.js';

const router = Router();

router.post(
  '/login',
  authRateLimiter,
  validateRequest({
    body: z.object({
      email: z.string().email(),
      password: z.string().min(1),
    }),
  }),
  async (req, res, next) => {
    try {
      const result = await loginStepOne(req.body, req);
      // MFA temporarily disabled — set session cookies directly on simple sign-in
      setAuthCookies(res, result, req);
      sendSuccess(res, {
        mfaRequired: false,
        user: result.user,
        csrfToken: result.csrfToken,
      });
      // sendSuccess(res, result);
    } catch (err) {
      next(err);
    }
  }
);

/* MFA routes temporarily disabled for simple sign-in
router.post(
  '/mfa/setup',
  mfaRateLimiter,
  validateRequest({
    body: z.object({
      mfaChallengeToken: z.string().min(10),
    }),
  }),
  async (req, res, next) => {
    try {
      const result = await setupMfa({ challengeToken: req.body.mfaChallengeToken }, req);
      sendSuccess(res, result);
    } catch (err) {
      next(err);
    }
  }
);

router.post(
  '/mfa/verify',
  mfaRateLimiter,
  validateRequest({
    body: z.object({
      mfaChallengeToken: z.string().min(10),
      code: z.string().min(6).max(10),
    }),
  }),
  async (req, res, next) => {
    try {
      const result = await verifyMfaLogin(
        { challengeToken: req.body.mfaChallengeToken, code: req.body.code },
        req
      );
      setAuthCookies(res, result, req);
      sendSuccess(res, {
        user: result.user,
        recoveryCodes: result.recoveryCodes,
        csrfToken: result.csrfToken,
      });
    } catch (err) {
      next(err);
    }
  }
);

router.post(
  '/mfa/recovery',
  mfaRateLimiter,
  validateRequest({
    body: z.object({
      mfaChallengeToken: z.string().min(10),
      recoveryCode: z.string().min(6).max(24),
    }),
  }),
  async (req, res, next) => {
    try {
      const result = await verifyMfaRecovery(
        { challengeToken: req.body.mfaChallengeToken, recoveryCode: req.body.recoveryCode },
        req
      );
      setAuthCookies(res, result, req);
      sendSuccess(res, {
        user: result.user,
        csrfToken: result.csrfToken,
      });
    } catch (err) {
      next(err);
    }
  }
);

router.post(
  '/mfa/step-up',
  authenticate,
  mfaRateLimiter,
  validateRequest({
    body: z.object({
      code: z.string().min(6).max(10),
    }),
  }),
  async (req, res, next) => {
    try {
      await verifyStepUpMfa({
        userId: req.user.id,
        sessionId: req.user.sessionId,
        code: req.body.code,
      });
      sendSuccess(res, { verified: true });
    } catch (err) {
      next(err);
    }
  }
);

router.post('/mfa/recovery-codes', authenticate, async (req, res, next) => {
  try {
    const codes = await regenerateRecoveryCodes({ userId: req.user.id, actor: req.user }, req);
    sendSuccess(res, { recoveryCodes: codes });
  } catch (err) {
    next(err);
  }
});
*/

router.post('/refresh', async (req, res, next) => {
  try {
    const token = req.cookies?.rprg_refresh || req.body?.refreshToken;
    const result = await refreshSession(token, req);
    setAuthCookies(res, result, req);
    sendSuccess(res, {
      user: result.user,
      csrfToken: result.csrfToken,
    });
  } catch (err) {
    clearAuthCookies(res, req);
    next(err);
  }
});

router.post('/logout', authenticate, async (req, res, next) => {
  try {
    await logoutSession({ sessionId: req.user.sessionId, user: req.user }, req);
    clearAuthCookies(res, req);
    sendSuccess(res, { loggedOut: true });
  } catch (err) {
    next(err);
  }
});

router.post('/logout-all', authenticate, async (req, res, next) => {
  try {
    await logoutAllSessions({ userId: req.user.id, user: req.user }, req);
    clearAuthCookies(res, req);
    sendSuccess(res, { loggedOutAll: true });
  } catch (err) {
    next(err);
  }
});

router.post(
  '/forgot-password',
  authRateLimiter,
  validateRequest({ body: z.object({ email: z.string().email() }) }),
  async (req, res, next) => {
    try {
      const result = await requestPasswordReset(req.body, req);
      sendSuccess(res, result);
    } catch (err) {
      next(err);
    }
  }
);

router.post(
  '/reset-password',
  authRateLimiter,
  validateRequest({
    body: z.object({
      token: z.string().min(10),
      newPassword: z.string().min(10),
    }),
  }),
  async (req, res, next) => {
    try {
      await resetPasswordWithToken(req.body, req);
      sendSuccess(res, { reset: true });
    } catch (err) {
      next(err);
    }
  }
);

router.post(
  '/change-password',
  authenticate,
  validateRequest({
    body: z.object({
      currentPassword: z.string().min(1),
      newPassword: z.string().min(10),
    }),
  }),
  async (req, res, next) => {
    try {
      await changePassword(
        {
          userId: req.user.id,
          currentPassword: req.body.currentPassword,
          newPassword: req.body.newPassword,
          actor: req.user,
        },
        req
      );
      sendSuccess(res, { changed: true });
    } catch (err) {
      next(err);
    }
  }
);

router.get('/me', authenticate, async (req, res, next) => {
  try {
    const userDoc = await User.findById(req.user.id).select('-passwordHash').lean();
    sendSuccess(res, {
      ...req.user,
      mobile: userDoc?.mobile || '',
      preferences: userDoc?.preferences || {},
      mfaEnrolled: Boolean(userDoc?.mfaEnrolled),
      lastLoginAt: userDoc?.lastLoginAt,
      csrfToken: req.cookies?.rprg_csrf || '',
    });
  } catch (err) {
    next(err);
  }
});

router.get('/sessions', authenticate, async (req, res, next) => {
  try {
    const sessions = await Session.find({
      userId: req.user.id,
      revokedAt: null,
      expiresAt: { $gt: new Date() },
    })
      .sort({ createdAt: -1 })
      .select('userAgent ipAddress mfaVerifiedAt createdAt expiresAt')
      .lean();
    sendSuccess(
      res,
      sessions.map((s) => ({
        ...s,
        id: String(s._id),
        isCurrent: String(s._id) === req.user.sessionId,
      }))
    );
  } catch (err) {
    next(err);
  }
});

router.delete('/sessions/:id', authenticate, async (req, res, next) => {
  try {
    await Session.findOneAndUpdate(
      { _id: req.params.id, userId: req.user.id, revokedAt: null },
      { revokedAt: new Date(), revokedReason: 'USER_REVOKED_SESSION' }
    );
    sendSuccess(res, { revoked: true });
  } catch (err) {
    next(err);
  }
});

export default router;
