import { Router } from 'express';
import { z } from 'zod';
import { listParties, getPartyById, upsertOrCreateParty } from '../services/party.service.js';
import { revealKycField, searchProposalsByPan } from '../services/proposal.service.js';
import { authenticate } from '../middleware/auth.middleware.js';
import { requirePermission, requireAnyPermission } from '../middleware/authorize.middleware.js';
import { validateRequest } from '../middleware/validate.middleware.js';
import { revealRateLimiter } from '../middleware/rateLimit.middleware.js';
import { PERMISSIONS } from '../constants/index.js';
import { idParamSchema, objectIdSchema, partyInputSchema } from '../validators/schemas.js';
import { sendPaginated, sendSuccess } from '../utils/response.js';

const router = Router();
router.use(authenticate);

// Parties
router.get(
  '/parties',
  requireAnyPermission([PERMISSIONS.PROPOSALS_READ, PERMISSIONS.PROPERTIES_READ]),
  async (req, res, next) => {
    try {
      const page = Math.max(1, Number(req.query.page) || 1);
      const limit = Math.min(50, Math.max(1, Number(req.query.limit) || 20));
      const result = await listParties({ search: req.query.search || '', page, limit });
      sendPaginated(res, result.items, { page: result.page, limit: result.limit, total: result.total });
    } catch (err) {
      next(err);
    }
  }
);

router.post(
  '/parties',
  requireAnyPermission([PERMISSIONS.PROPOSALS_CREATE, PERMISSIONS.PROPERTIES_CREATE]),
  validateRequest({ body: partyInputSchema }),
  async (req, res, next) => {
    try {
      const party = await upsertOrCreateParty(req.body, req.user.id);
      sendSuccess(res, party, 201);
    } catch (err) {
      next(err);
    }
  }
);

router.get(
  '/parties/:id',
  requireAnyPermission([PERMISSIONS.PROPOSALS_READ, PERMISSIONS.PROPERTIES_READ]),
  validateRequest({ params: idParamSchema }),
  async (req, res, next) => {
    try {
      const party = await getPartyById(req.params.id);
      sendSuccess(res, party);
    } catch (err) {
      next(err);
    }
  }
);

router.patch(
  '/parties/:id',
  requireAnyPermission([PERMISSIONS.PROPOSALS_UPDATE, PERMISSIONS.PROPERTIES_UPDATE]),
  validateRequest({ params: idParamSchema, body: partyInputSchema }),
  async (req, res, next) => {
    try {
      const party = await upsertOrCreateParty(
        { ...req.body, partyId: req.params.id, updateParty: true },
        req.user.id
      );
      sendSuccess(res, party);
    } catch (err) {
      next(err);
    }
  }
);

// KYC sensitive reveal and blind-index search
router.post(
  '/kyc/:id/reveal',
  requirePermission(PERMISSIONS.KYC_REVEAL),
  revealRateLimiter,
  validateRequest({
    params: idParamSchema,
    body: z.object({
      proposalId: objectIdSchema,
      field: z.enum(['PAN', 'AADHAAR']),
      reason: z.string().trim().min(5).max(300),
    }),
  }),
  async (req, res, next) => {
    try {
      const result = await revealKycField(
        {
          proposalId: req.body.proposalId,
          kycRecordId: req.params.id,
          field: req.body.field,
          reason: req.body.reason,
        },
        req.user,
        req
      );
      sendSuccess(res, result);
    } catch (err) {
      next(err);
    }
  }
);

router.post(
  '/kyc/search-pan',
  requirePermission(PERMISSIONS.KYC_SEARCH_PAN),
  validateRequest({
    body: z.object({
      pan: z.string().trim().min(10).max(12),
    }),
  }),
  async (req, res, next) => {
    try {
      const matches = await searchProposalsByPan(req.body.pan, req.user, req);
      sendSuccess(res, matches);
    } catch (err) {
      next(err);
    }
  }
);

export default router;
