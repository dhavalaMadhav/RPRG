import { Router } from 'express';
import { z } from 'zod';
import {
  listUsers,
  getUserById,
  createUser,
  updateUser,
  deactivateUser,
  activateUser,
  revokeUserSessions,
  resetUserMfa,
  listRoles,
  listAllPermissions,
} from '../services/user.service.js';
import {
  listMasterData,
  createMasterItem,
  updateMasterItem,
  listLocations,
  createLocation,
  updateLocation,
} from '../services/master.service.js';
import { queryAuditLogs, getAuditLogById, recordAuditEvent } from '../services/audit.service.js';
import { LoanProposal, Property, Role } from '../models/index.js';
import { serializeProposal } from '../services/proposal.service.js';
import { serializeProperty } from '../services/property.service.js';
import { authenticate } from '../middleware/auth.middleware.js';
import { requirePermission, requireAnyPermission } from '../middleware/authorize.middleware.js';
import { validateRequest } from '../middleware/validate.middleware.js';
import { AUDIT_ACTIONS, MASTER_CATEGORIES, PERMISSIONS } from '../constants/index.js';
import {
  createLocationSchema,
  createMasterSchema,
  createUserSchema,
  idParamSchema,
  updateUserSchema,
} from '../validators/schemas.js';
import { sendPaginated, sendSuccess } from '../utils/response.js';
import { NotFoundError } from '../utils/errors.js';

const router = Router();
router.use(authenticate);

// Users
router.get('/users', requirePermission(PERMISSIONS.USERS_READ), async (req, res, next) => {
  try {
    const page = Math.max(1, Number(req.query.page) || 1);
    const limit = Math.min(100, Math.max(1, Number(req.query.limit) || 20));
    const result = await listUsers({ ...req.query, page, limit });
    sendPaginated(res, result.items, { page: result.page, limit: result.limit, total: result.total });
  } catch (err) {
    next(err);
  }
});

router.post(
  '/users',
  requirePermission(PERMISSIONS.USERS_CREATE),
  validateRequest({ body: createUserSchema }),
  async (req, res, next) => {
    try {
      const created = await createUser(req.body, req.user, req);
      sendSuccess(res, created, 201);
    } catch (err) {
      next(err);
    }
  }
);

router.get(
  '/users/:id',
  requirePermission(PERMISSIONS.USERS_READ),
  validateRequest({ params: idParamSchema }),
  async (req, res, next) => {
    try {
      const user = await getUserById(req.params.id);
      sendSuccess(res, user);
    } catch (err) {
      next(err);
    }
  }
);

router.patch(
  '/users/:id',
  requirePermission(PERMISSIONS.USERS_UPDATE),
  validateRequest({ params: idParamSchema, body: updateUserSchema }),
  async (req, res, next) => {
    try {
      const updated = await updateUser(req.params.id, req.body, req.user, req);
      sendSuccess(res, updated);
    } catch (err) {
      next(err);
    }
  }
);

router.post(
  '/users/:id/deactivate',
  requirePermission(PERMISSIONS.USERS_DEACTIVATE),
  validateRequest({ params: idParamSchema }),
  async (req, res, next) => {
    try {
      const updated = await deactivateUser(req.params.id, req.user, req);
      sendSuccess(res, updated);
    } catch (err) {
      next(err);
    }
  }
);

router.post(
  '/users/:id/activate',
  requirePermission(PERMISSIONS.USERS_DEACTIVATE),
  validateRequest({ params: idParamSchema }),
  async (req, res, next) => {
    try {
      const updated = await activateUser(req.params.id, req.user, req);
      sendSuccess(res, updated);
    } catch (err) {
      next(err);
    }
  }
);

router.post(
  '/users/:id/revoke-sessions',
  requirePermission(PERMISSIONS.USERS_UPDATE),
  validateRequest({ params: idParamSchema }),
  async (req, res, next) => {
    try {
      const result = await revokeUserSessions(req.params.id, req.user, req);
      sendSuccess(res, result);
    } catch (err) {
      next(err);
    }
  }
);

router.post(
  '/users/:id/reset-mfa',
  requirePermission(PERMISSIONS.USERS_UPDATE),
  validateRequest({ params: idParamSchema }),
  async (req, res, next) => {
    try {
      const result = await resetUserMfa(req.params.id, req.user, req);
      sendSuccess(res, result);
    } catch (err) {
      next(err);
    }
  }
);

router.get('/roles', requirePermission(PERMISSIONS.USERS_READ), async (req, res, next) => {
  try {
    const roles = await listRoles();
    sendSuccess(res, roles);
  } catch (err) {
    next(err);
  }
});

router.patch(
  '/roles/:id',
  requirePermission(PERMISSIONS.SETTINGS_MANAGE),
  validateRequest({
    params: idParamSchema,
    body: z.object({
      permissions: z.array(z.string()),
    }),
  }),
  async (req, res, next) => {
    try {
      const role = await Role.findByIdAndUpdate(
        req.params.id,
        { $set: { permissions: req.body.permissions, updatedBy: req.user.id } },
        { new: true }
      ).lean();
      if (!role) throw new NotFoundError('Role not found.');
      await recordAuditEvent({
        actor: req.user,
        action: AUDIT_ACTIONS.PERMISSION_CHANGE,
        resourceType: 'ROLE',
        resourceId: role._id,
        description: `Updated permissions for role ${role.name}`,
        req,
      });
      sendSuccess(res, role);
    } catch (err) {
      next(err);
    }
  }
);

router.get('/permissions', requirePermission(PERMISSIONS.USERS_READ), (req, res) => {
  sendSuccess(res, listAllPermissions());
});

// Master Data & Locations
router.get('/masters', requirePermission(PERMISSIONS.MASTERS_READ), async (req, res, next) => {
  try {
    const includeInactive = req.query.includeInactive === 'true';
    const items = await listMasterData({
      category: req.query.category,
      includeInactive,
      search: req.query.search || '',
    });
    sendSuccess(res, items);
  } catch (err) {
    next(err);
  }
});

router.get('/masters/locations', requirePermission(PERMISSIONS.MASTERS_READ), async (req, res, next) => {
  try {
    const items = await listLocations({
      level: req.query.level,
      parentId: req.query.parentId === 'null' ? null : req.query.parentId,
      includeInactive: req.query.includeInactive === 'true',
    });
    sendSuccess(res, items);
  } catch (err) {
    next(err);
  }
});

router.post(
  '/masters/locations',
  requirePermission(PERMISSIONS.MASTERS_MANAGE),
  validateRequest({ body: createLocationSchema }),
  async (req, res, next) => {
    try {
      const created = await createLocation(req.body, req.user, req);
      sendSuccess(res, created, 201);
    } catch (err) {
      next(err);
    }
  }
);

router.patch(
  '/masters/locations/:id',
  requirePermission(PERMISSIONS.MASTERS_MANAGE),
  validateRequest({
    params: idParamSchema,
    body: z.object({
      name: z.string().trim().min(1).max(160).optional(),
      code: z.string().trim().max(40).optional(),
      sortOrder: z.number().int().optional(),
      isActive: z.boolean().optional(),
    }),
  }),
  async (req, res, next) => {
    try {
      const updated = await updateLocation(req.params.id, req.body, req.user, req);
      sendSuccess(res, updated);
    } catch (err) {
      next(err);
    }
  }
);

router.get(
  '/masters/:category',
  requirePermission(PERMISSIONS.MASTERS_READ),
  validateRequest({
    params: z.object({ category: z.enum(Object.values(MASTER_CATEGORIES)) }),
  }),
  async (req, res, next) => {
    try {
      const items = await listMasterData({
        category: req.params.category,
        includeInactive: req.query.includeInactive === 'true',
        search: req.query.search || '',
      });
      sendSuccess(res, items);
    } catch (err) {
      next(err);
    }
  }
);

router.post(
  '/masters/:category',
  requirePermission(PERMISSIONS.MASTERS_MANAGE),
  validateRequest({
    params: z.object({ category: z.enum(Object.values(MASTER_CATEGORIES)) }),
    body: createMasterSchema,
  }),
  async (req, res, next) => {
    try {
      const created = await createMasterItem(
        { ...req.body, category: req.params.category },
        req.user,
        req
      );
      sendSuccess(res, created, 201);
    } catch (err) {
      next(err);
    }
  }
);

router.patch(
  '/masters/:category/:id',
  requirePermission(PERMISSIONS.MASTERS_MANAGE),
  validateRequest({
    params: z.object({
      category: z.enum(Object.values(MASTER_CATEGORIES)),
      id: idParamSchema.shape.id,
    }),
    body: z.object({
      label: z.string().trim().min(1).max(160).optional(),
      description: z.string().trim().max(400).optional(),
      sortOrder: z.number().int().optional(),
      isActive: z.boolean().optional(),
    }),
  }),
  async (req, res, next) => {
    try {
      const updated = await updateMasterItem(req.params.id, req.body, req.user, req);
      sendSuccess(res, updated);
    } catch (err) {
      next(err);
    }
  }
);

// Audit logs
router.get('/audit-logs', requirePermission(PERMISSIONS.AUDIT_READ), async (req, res, next) => {
  try {
    const page = Math.max(1, Number(req.query.page) || 1);
    const limit = Math.min(100, Math.max(1, Number(req.query.limit) || 25));
    const result = await queryAuditLogs({
      actorId: req.query.actorId,
      actorRole: req.query.actorRole,
      action: req.query.action,
      resourceType: req.query.resourceType,
      result: req.query.result,
      fromDate: req.query.fromDate,
      toDate: req.query.toDate,
      search: req.query.search,
      page,
      limit,
    });
    sendPaginated(res, result.items, { page: result.page, limit: result.limit, total: result.total });
  } catch (err) {
    next(err);
  }
});

router.get(
  '/audit-logs/:id',
  requirePermission(PERMISSIONS.AUDIT_READ),
  validateRequest({ params: idParamSchema }),
  async (req, res, next) => {
    try {
      const item = await getAuditLogById(req.params.id);
      if (!item) throw new NotFoundError('Audit log entry not found.');
      sendSuccess(res, item);
    } catch (err) {
      next(err);
    }
  }
);

// Archived Records
router.get(
  '/archived',
  requireAnyPermission([PERMISSIONS.PROPOSALS_RESTORE, PERMISSIONS.PROPERTIES_RESTORE]),
  async (req, res, next) => {
    try {
      const [proposals, properties] = await Promise.all([
        LoanProposal.find({ deletedAt: { $ne: null } })
          .sort({ deletedAt: -1 })
          .limit(100)
          .populate('borrowerPartyId', 'name')
          .populate('deletedBy', 'fullName email')
          .lean(),
        Property.find({ deletedAt: { $ne: null } })
          .sort({ deletedAt: -1 })
          .limit(100)
          .populate('owners.partyId', 'name')
          .populate('deletedBy', 'fullName email')
          .lean(),
      ]);

      sendSuccess(res, {
        proposals: proposals.map((p) => serializeProposal(p)),
        properties: properties.map((pr) => serializeProperty(pr)),
      });
    } catch (err) {
      next(err);
    }
  }
);

export default router;
