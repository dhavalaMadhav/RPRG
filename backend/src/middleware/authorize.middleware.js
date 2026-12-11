import { ForbiddenError, AuthenticationError } from '../utils/errors.js';
import { hasPermission, hasAnyPermission } from '../security/permissions/rbac.js';
import { recordAuditEvent } from '../services/audit.service.js';

export function requirePermission(permission) {
  return async (req, res, next) => {
    if (!req.user) {
      return next(new AuthenticationError());
    }
    if (!hasPermission(req.user.permissions, permission)) {
      await recordAuditEvent({
        actor: req.user,
        action: 'ACCESS_DENIED',
        resourceType: 'PERMISSION',
        description: `Denied access requiring permission ${permission} on ${req.method} ${req.originalUrl}`,
        result: 'DENIED',
        req,
      }).catch(() => {});
      return next(new ForbiddenError(`Missing required permission: ${permission}`));
    }
    return next();
  };
}

export function requireAnyPermission(permissions) {
  return async (req, res, next) => {
    if (!req.user) {
      return next(new AuthenticationError());
    }
    if (!hasAnyPermission(req.user.permissions, permissions)) {
      return next(new ForbiddenError('You do not have permission to perform this action.'));
    }
    return next();
  };
}
