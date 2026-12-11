import { DEFAULT_ROLE_PERMISSIONS } from '../../constants/index.js';
import { ForbiddenError } from '../../utils/errors.js';

export function hasPermission(userPermissions, requiredPermission) {
  if (!Array.isArray(userPermissions) || !requiredPermission) return false;
  return userPermissions.includes(requiredPermission);
}

export function hasAnyPermission(userPermissions, requiredList) {
  if (!Array.isArray(requiredList) || requiredList.length === 0) return false;
  return requiredList.some((perm) => hasPermission(userPermissions, perm));
}

/**
 * Evaluates record-level data scope.
 * Provisional policy: firm-wide access for authorized internal roles, with extensible hook
 * for assigned/branch restriction if RPRG enables scoped records later.
 */
export function buildRecordScopeFilter(user) {
  if (!user) return { _id: null };
  if (user.dataScope === 'ASSIGNED' && user.role !== 'SUPER_ADMIN') {
    return {
      $or: [{ createdBy: user.id }, { assignedTo: user.id }],
    };
  }
  return {};
}

export function assertRecordAccess(user, record) {
  if (!user || !record) {
    throw new ForbiddenError('Access denied.');
  }
  if (user.dataScope === 'ASSIGNED' && user.role !== 'SUPER_ADMIN') {
    const isCreator = record.createdBy && String(record.createdBy) === String(user.id);
    const isAssigned = record.assignedTo && String(record.assignedTo) === String(user.id);
    if (!isCreator && !isAssigned) {
      throw new ForbiddenError('You do not have access to this record.');
    }
  }
}

export function getDefaultPermissionsForRole(roleName) {
  return DEFAULT_ROLE_PERMISSIONS[roleName] ? [...DEFAULT_ROLE_PERMISSIONS[roleName]] : [];
}
