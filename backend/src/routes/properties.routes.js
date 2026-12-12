import { Router } from 'express';
import { z } from 'zod';
import {
  createProperty,
  listProperties,
  getPropertyById,
  updateProperty,
  updatePropertyLocation,
  checkPropertyDuplicates,
  archiveProperty,
  discardPropertyDraft,
  restoreProperty,
  serializeProperty,
} from '../services/property.service.js';
import { listResourceMedia, listResourceDocuments } from '../services/media.service.js';
import { listRecordVersions } from '../services/version.service.js';
import { queryAuditLogs } from '../services/audit.service.js';
import { listReports } from '../services/report.service.js';
import { ProposalProperty } from '../models/index.js';
import { authenticate } from '../middleware/auth.middleware.js';
import { requireAnyPermission, requirePermission } from '../middleware/authorize.middleware.js';
import { validateRequest } from '../middleware/validate.middleware.js';
import { buildRecordScopeFilter } from '../security/permissions/rbac.js';
import { PERMISSIONS } from '../constants/index.js';
import { idParamSchema, propertyBodySchema } from '../validators/schemas.js';
import { sendPaginated, sendSuccess } from '../utils/response.js';
import { decimalToString } from '../utils/decimal.js';

const router = Router();
router.use(authenticate);

router.get('/', requirePermission(PERMISSIONS.PROPERTIES_READ), async (req, res, next) => {
  try {
    const scope = buildRecordScopeFilter(req.user);
    const page = Math.max(1, Number(req.query.page) || 1);
    const limit = Math.min(100, Math.max(1, Number(req.query.limit) || 20));
    const result = await listProperties({ ...req.query, page, limit }, scope);
    sendPaginated(res, result.items, { page: result.page, limit: result.limit, total: result.total });
  } catch (err) {
    next(err);
  }
});

router.post(
  '/',
  requirePermission(PERMISSIONS.PROPERTIES_CREATE),
  validateRequest({ body: propertyBodySchema }),
  async (req, res, next) => {
    try {
      const created = await createProperty(req.body, req.user, req);
      sendSuccess(res, created, 201);
    } catch (err) {
      next(err);
    }
  }
);

router.post(
  '/duplicate-check',
  requirePermission(PERMISSIONS.PROPERTIES_READ),
  async (req, res, next) => {
    try {
      const candidates = await checkPropertyDuplicates(req.body || {});
      sendSuccess(res, candidates);
    } catch (err) {
      next(err);
    }
  }
);

router.get(
  '/:id',
  requirePermission(PERMISSIONS.PROPERTIES_READ),
  validateRequest({ params: idParamSchema }),
  async (req, res, next) => {
    try {
      const item = await getPropertyById(req.params.id, req.user, req);
      sendSuccess(res, item);
    } catch (err) {
      next(err);
    }
  }
);

router.patch(
  '/:id',
  requirePermission(PERMISSIONS.PROPERTIES_UPDATE),
  validateRequest({ params: idParamSchema, body: propertyBodySchema.partial() }),
  async (req, res, next) => {
    try {
      const updated = await updateProperty(req.params.id, req.body, req.user, req);
      sendSuccess(res, updated);
    } catch (err) {
      next(err);
    }
  }
);

router.patch(
  '/:id/location',
  requirePermission(PERMISSIONS.PROPERTIES_UPDATE),
  validateRequest({
    params: idParamSchema,
    body: z.object({
      latitude: z.number().min(-90).max(90),
      longitude: z.number().min(-180).max(180),
      expectedVersion: z.number().int().positive().optional(),
    }),
  }),
  async (req, res, next) => {
    try {
      const updated = await updatePropertyLocation(req.params.id, req.body, req.user, req);
      sendSuccess(res, updated);
    } catch (err) {
      next(err);
    }
  }
);

router.delete(
  '/:id',
  requirePermission(PERMISSIONS.PROPERTIES_ARCHIVE),
  validateRequest({
    params: idParamSchema,
    body: z.object({ reason: z.string().trim().min(3).max(400).optional() }).optional(),
  }),
  async (req, res, next) => {
    try {
      const archived = await archiveProperty(req.params.id, { reason: req.body?.reason }, req.user, req);
      sendSuccess(res, archived);
    } catch (err) {
      next(err);
    }
  }
);

router.delete(
  '/:id/draft',
  requireAnyPermission([PERMISSIONS.PROPERTIES_CREATE, PERMISSIONS.PROPERTIES_UPDATE, PERMISSIONS.PROPERTIES_ARCHIVE]),
  validateRequest({ params: idParamSchema }),
  async (req, res, next) => {
    try {
      const result = await discardPropertyDraft(req.params.id, req.user, req);
      sendSuccess(res, result);
    } catch (err) {
      next(err);
    }
  }
);

router.post(
  '/:id/restore',
  requirePermission(PERMISSIONS.PROPERTIES_RESTORE),
  validateRequest({ params: idParamSchema }),
  async (req, res, next) => {
    try {
      const restored = await restoreProperty(req.params.id, req.user, req);
      sendSuccess(res, restored);
    } catch (err) {
      next(err);
    }
  }
);

router.get(
  '/:id/proposals',
  requirePermission(PERMISSIONS.PROPERTIES_READ),
  validateRequest({ params: idParamSchema }),
  async (req, res, next) => {
    try {
      const links = await ProposalProperty.find({ propertyId: req.params.id, deletedAt: null })
        .populate({
          path: 'proposalId',
          match: { deletedAt: null },
          populate: { path: 'borrowerPartyId', select: 'name mobile' },
        })
        .lean();
      const proposals = links
        .filter((l) => l.proposalId)
        .map((l) => ({
          linkId: String(l._id),
          linkedAt: l.linkedAt,
          remarks: l.remarks,
          proposal: {
            ...l.proposalId,
            id: String(l.proposalId._id),
            requestedLoanAmount: decimalToString(l.proposalId.requestedLoanAmount),
          },
        }));
      sendSuccess(res, proposals);
    } catch (err) {
      next(err);
    }
  }
);

router.get(
  '/:id/media',
  requirePermission(PERMISSIONS.MEDIA_READ),
  validateRequest({ params: idParamSchema }),
  async (req, res, next) => {
    try {
      const items = await listResourceMedia('PROPERTY', req.params.id);
      sendSuccess(res, items.map((m) => ({ ...m, id: String(m._id) })));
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
      const items = await listResourceDocuments('PROPERTY', req.params.id);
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
      const versions = await listRecordVersions('PROPERTY', req.params.id);
      sendSuccess(res, versions);
    } catch (err) {
      next(err);
    }
  }
);

router.get(
  '/:id/activity',
  requirePermission(PERMISSIONS.PROPERTIES_READ),
  validateRequest({ params: idParamSchema }),
  async (req, res, next) => {
    try {
      const logs = await queryAuditLogs({ resourceType: 'PROPERTY', limit: 30 });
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
      const result = await listReports({ resourceType: 'PROPERTY', resourceId: req.params.id, limit: 50 });
      sendSuccess(res, result.items);
    } catch (err) {
      next(err);
    }
  }
);

export { serializeProperty };
export default router;
