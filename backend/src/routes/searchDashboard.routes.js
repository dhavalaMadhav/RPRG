import { Router } from 'express';
import { z } from 'zod';
import { globalSmartSearch } from '../services/search.service.js';
import {
  getDashboardSummary,
  getDashboardTrends,
  getDashboardAttention,
  getDashboardActivity,
} from '../services/dashboard.service.js';
import { authenticate } from '../middleware/auth.middleware.js';
import { requireAnyPermission } from '../middleware/authorize.middleware.js';
import { validateRequest } from '../middleware/validate.middleware.js';
import { PERMISSIONS } from '../constants/index.js';
import { objectIdSchema } from '../validators/schemas.js';
import { sendSuccess } from '../utils/response.js';

const router = Router();
router.use(authenticate);

router.post(
  '/search',
  requireAnyPermission([PERMISSIONS.PROPOSALS_READ, PERMISSIONS.PROPERTIES_READ]),
  validateRequest({
    body: z.object({
      query: z.string().trim().max(200).optional().default(''),
      type: z.enum(['ALL', 'PROPOSALS', 'PROPERTIES']).optional().default('ALL'),
      stateId: objectIdSchema.optional().nullable(),
      districtId: objectIdSchema.optional().nullable(),
      mandalId: objectIdSchema.optional().nullable(),
      villageId: objectIdSchema.optional().nullable(),
      limit: z.number().int().min(1).max(50).optional().default(20),
    }),
  }),
  async (req, res, next) => {
    try {
      const results = await globalSmartSearch(req.body, req.user, req);
      sendSuccess(res, results);
    } catch (err) {
      next(err);
    }
  }
);

router.get('/dashboard/summary', async (req, res, next) => {
  try {
    const data = await getDashboardSummary(req.user);
    sendSuccess(res, data);
  } catch (err) {
    next(err);
  }
});

router.get('/dashboard/trends', async (req, res, next) => {
  try {
    const data = await getDashboardTrends(req.user);
    sendSuccess(res, data);
  } catch (err) {
    next(err);
  }
});

router.get('/dashboard/attention', async (req, res, next) => {
  try {
    const data = await getDashboardAttention(req.user);
    sendSuccess(res, data);
  } catch (err) {
    next(err);
  }
});

router.get('/dashboard/activity', async (req, res, next) => {
  try {
    const data = await getDashboardActivity(req.user);
    sendSuccess(res, data);
  } catch (err) {
    next(err);
  }
});

export default router;
