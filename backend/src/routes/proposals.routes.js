import { Router } from 'express';
import { z } from 'zod';
import {
  createProposal,
  listProposals,
  getProposalById,
  updateProposal,
  linkPropertyToProposal,
  unlinkPropertyFromProposal,
  archiveProposal,
  discardProposalDraft,
  restoreProposal,
} from '../services/proposal.service.js';
import { listResourceDocuments } from '../services/media.service.js';
import { listRecordVersions } from '../services/version.service.js';
import { queryAuditLogs } from '../services/audit.service.js';
import { listReports } from '../services/report.service.js';
import { ProposalProperty } from '../models/index.js';
import { serializeProperty } from '../services/property.service.js';
import { authenticate } from '../middleware/auth.middleware.js';
import { requireAnyPermission, requirePermission } from '../middleware/authorize.middleware.js';
import { validateRequest } from '../middleware/validate.middleware.js';
import { buildRecordScopeFilter } from '../security/permissions/rbac.js';
import { PERMISSIONS } from '../constants/index.js';
import { idParamSchema, objectIdSchema, proposalBodySchema } from '../validators/schemas.js';
import { sendPaginated, sendSuccess } from '../utils/response.js';

const router = Router();
router.use(authenticate);

router.get('/', requirePermission(PERMISSIONS.PROPOSALS_READ), async (req, res, next) => {
  try {
    const scope = buildRecordScopeFilter(req.user);
    const page = Math.max(1, Number(req.query.page) || 1);
    const limit = Math.min(100, Math.max(1, Number(req.query.limit) || 20));
    const result = await listProposals({ ...req.query, page, limit }, scope);
    sendPaginated(res, result.items, { page: result.page, limit: result.limit, total: result.total });
  } catch (err) {
    next(err);
  }
});

router.post(
  '/',
  requirePermission(PERMISSIONS.PROPOSALS_CREATE),
  validateRequest({ body: proposalBodySchema }),
  async (req, res, next) => {
    try {
      const created = await createProposal(req.body, req.user, req);
      sendSuccess(res, created, 201);
    } catch (err) {
      next(err);
    }
  }
);

router.get(
  '/:id',
  requirePermission(PERMISSIONS.PROPOSALS_READ),
  validateRequest({ params: idParamSchema }),
  async (req, res, next) => {
    try {
      const item = await getProposalById(req.params.id, req.user, req);
      sendSuccess(res, item);
    } catch (err) {
      next(err);
    }
  }
);

router.patch(
  '/:id',
  requirePermission(PERMISSIONS.PROPOSALS_UPDATE),
  validateRequest({ params: idParamSchema, body: proposalBodySchema.partial() }),
  async (req, res, next) => {
    try {
      const updated = await updateProposal(req.params.id, req.body, req.user, req);
      sendSuccess(res, updated);
    } catch (err) {
      next(err);
    }
  }
);

router.delete(
  '/:id',
  requirePermission(PERMISSIONS.PROPOSALS_ARCHIVE),
  validateRequest({
    params: idParamSchema,
    body: z.object({ reason: z.string().trim().min(3).max(400).optional() }).optional(),
  }),
  async (req, res, next) => {
    try {
      const archived = await archiveProposal(req.params.id, { reason: req.body?.reason }, req.user, req);
      sendSuccess(res, archived);
    } catch (err) {
      next(err);
    }
  }
);

router.delete(
  '/:id/draft',
  requireAnyPermission([PERMISSIONS.PROPOSALS_CREATE, PERMISSIONS.PROPOSALS_UPDATE, PERMISSIONS.PROPOSALS_ARCHIVE]),
  validateRequest({ params: idParamSchema }),
  async (req, res, next) => {
    try {
      const result = await discardProposalDraft(req.params.id, req.user, req);
      sendSuccess(res, result);
    } catch (err) {
      next(err);
    }
  }
);

router.post(
  '/:id/restore',
  requirePermission(PERMISSIONS.PROPOSALS_RESTORE),
  validateRequest({ params: idParamSchema }),
  async (req, res, next) => {
    try {
      const restored = await restoreProposal(req.params.id, req.user, req);
      sendSuccess(res, restored);
    } catch (err) {
      next(err);
    }
  }
);

router.get(
  '/:id/properties',
  requirePermission(PERMISSIONS.PROPOSALS_READ),
  validateRequest({ params: idParamSchema }),
  async (req, res, next) => {
    try {
      const links = await ProposalProperty.find({ proposalId: req.params.id, deletedAt: null })
        .populate({
          path: 'propertyId',
          match: { deletedAt: null },
          populate: { path: 'owners.partyId', select: 'name mobile' },
        })
        .lean();
      const props = links
        .filter((l) => l.propertyId)
        .map((l) => ({
          linkId: String(l._id),
          linkedAt: l.linkedAt,
          remarks: l.remarks,
          property: serializeProperty(l.propertyId),
        }));
      sendSuccess(res, props);
    } catch (err) {
      next(err);
    }
  }
);

router.post(
  '/:id/properties',
  requirePermission(PERMISSIONS.PROPERTIES_LINK),
  validateRequest({
    params: idParamSchema,
    body: z.object({
      propertyId: objectIdSchema,
      remarks: z.string().trim().max(400).optional().default(''),
    }),
  }),
  async (req, res, next) => {
    try {
      const link = await linkPropertyToProposal(req.params.id, req.body, req.user, req);
      sendSuccess(res, link, 201);
    } catch (err) {
      next(err);
    }
  }
);

router.delete(
  '/:id/properties/:propertyId',
  requirePermission(PERMISSIONS.PROPERTIES_LINK),
  validateRequest({
    params: z.object({ id: objectIdSchema, propertyId: objectIdSchema }),
  }),
  async (req, res, next) => {
    try {
      const result = await unlinkPropertyFromProposal(
        req.params.id,
        req.params.propertyId,
        req.user,
        req
      );
      sendSuccess(res, result);
    } catch (err) {
      next(err);
    }
  }
);

router.get(
  '/:id/documents',
  requirePermission(PERMISSIONS.DOCUMENTS_READ),
  validateRequest({ params: idParamSchema }),
  async (req, res, next) => {
    try {
      const items = await listResourceDocuments('PROPOSAL', req.params.id);
      sendSuccess(res, items.map((d) => ({ ...d, id: String(d._id) })));
    } catch (err) {
      next(err);
    }
  }
);

router.get(
  '/:id/versions',
  requirePermission(PERMISSIONS.VERSIONS_READ),
  validateRequest({ params: idParamSchema }),
  async (req, res, next) => {
    try {
      const versions = await listRecordVersions('PROPOSAL', req.params.id);
      sendSuccess(res, versions);
    } catch (err) {
      next(err);
    }
  }
);

router.get(
  '/:id/activity',
  requirePermission(PERMISSIONS.PROPOSALS_READ),
  validateRequest({ params: idParamSchema }),
  async (req, res, next) => {
    try {
      const logs = await queryAuditLogs({ resourceType: 'PROPOSAL', limit: 30 });
      const filtered = logs.items.filter((l) => String(l.resourceId) === String(req.params.id));
      sendSuccess(res, filtered);
    } catch (err) {
      next(err);
    }
  }
);

router.get(
  '/:id/reports',
  requirePermission(PERMISSIONS.REPORTS_READ),
  validateRequest({ params: idParamSchema }),
  async (req, res, next) => {
    try {
      const result = await listReports({ resourceType: 'PROPOSAL', resourceId: req.params.id, limit: 50 });
      sendSuccess(res, result.items);
    } catch (err) {
      next(err);
    }
  }
);

export default router;
