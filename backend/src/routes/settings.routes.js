import { Router } from 'express';
import { z } from 'zod';
import { User, Notification } from '../models/index.js';
import { authenticate } from '../middleware/auth.middleware.js';
import { validateRequest } from '../middleware/validate.middleware.js';
import { idParamSchema } from '../validators/schemas.js';
import { validateIndianMobile } from '../utils/indianValidators.js';
import { ValidationError } from '../utils/errors.js';
import { sendSuccess } from '../utils/response.js';
import { getEnv } from '../config/env.js';

const router = Router();
router.use(authenticate);

router.get('/settings/profile', async (req, res, next) => {
  try {
    const user = await User.findById(req.user.id).select('-passwordHash').lean();
    sendSuccess(res, {
      id: String(user._id),
      fullName: user.fullName,
      email: user.email,
      mobile: user.mobile,
      role: user.role,
      branchCode: user.branchCode,
      mfaEnrolled: user.mfaEnrolled,
      avatarUrl: user.avatarUrl || '',
    });
  } catch (err) {
    next(err);
  }
});

router.patch(
  '/settings/profile',
  validateRequest({
    body: z.object({
      fullName: z.string().trim().min(2).max(160).optional(),
      mobile: z.string().trim().max(24).optional(),
    }),
  }),
  async (req, res, next) => {
    try {
      const updates = { ...req.body };
      if (updates.mobile !== undefined) {
        const trimmed = String(updates.mobile || '').trim();
        if (trimmed) {
          const mobileCheck = validateIndianMobile(trimmed);
          if (!mobileCheck.valid) {
            throw new ValidationError(mobileCheck.message);
          }
          updates.mobile = mobileCheck.normalized;
        } else {
          updates.mobile = '';
        }
      }
      const updated = await User.findByIdAndUpdate(
        req.user.id,
        { $set: updates },
        { new: true }
      )
        .select('-passwordHash')
        .lean();
      sendSuccess(res, {
        id: String(updated._id),
        fullName: updated.fullName,
        email: updated.email,
        mobile: updated.mobile,
        role: updated.role,
      });
    } catch (err) {
      next(err);
    }
  }
);

router.get('/settings/preferences', async (req, res, next) => {
  try {
    const user = await User.findById(req.user.id).select('preferences').lean();
    const env = getEnv();
    sendSuccess(res, {
      ...(user?.preferences || {}),
      appInfo: {
        portalName: 'RPRG Portal',
        fullName: 'ATFMS — Asset-Backed Transaction Finance Management System',
        version: '1.0.0',
        developer: 'Halftone Systems (HTS)',
        client: 'RPRG Law Firm, Hyderabad',
        supportEmail: env.SUPPORT_EMAIL || '',
        supportPhone: env.SUPPORT_PHONE || '',
      },
    });
  } catch (err) {
    next(err);
  }
});

router.patch(
  '/settings/preferences',
  validateRequest({
    body: z.object({
      theme: z.enum(['light', 'dark', 'system']).optional(),
      dateFormat: z.enum(['DD MMM YYYY', 'DD/MM/YYYY', 'YYYY-MM-DD']).optional(),
      defaultReportLanguage: z.enum(['en', 'te', 'hi']).optional(),
      recordsPerPage: z.number().int().min(10).max(100).optional(),
      notificationsEnabled: z.boolean().optional(),
    }),
  }),
  async (req, res, next) => {
    try {
      const setObj = {};
      for (const [k, v] of Object.entries(req.body)) {
        setObj[`preferences.${k}`] = v;
      }
      const updated = await User.findByIdAndUpdate(
        req.user.id,
        { $set: setObj },
        { new: true }
      )
        .select('preferences')
        .lean();
      sendSuccess(res, updated.preferences);
    } catch (err) {
      next(err);
    }
  }
);

router.get('/notifications', async (req, res, next) => {
  try {
    const items = await Notification.find({ userId: req.user.id })
      .sort({ createdAt: -1 })
      .limit(25)
      .lean();
    sendSuccess(res, items.map((n) => ({ ...n, id: String(n._id) })));
  } catch (err) {
    next(err);
  }
});

router.patch(
  '/notifications/:id/read',
  validateRequest({ params: idParamSchema }),
  async (req, res, next) => {
    try {
      const updated = await Notification.findOneAndUpdate(
        { _id: req.params.id, userId: req.user.id },
        { $set: { isRead: true, readAt: new Date() } },
        { new: true }
      ).lean();
      sendSuccess(res, updated);
    } catch (err) {
      next(err);
    }
  }
);

export default router;
