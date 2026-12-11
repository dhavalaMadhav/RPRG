import { AuditLog } from '../models/index.js';
import { getLogger } from '../config/logger.js';

const SENSITIVE_KEYS = new Set([
  'password',
  'passwordHash',
  'currentPassword',
  'newPassword',
  'pan',
  'panNumber',
  'panEncrypted',
  'aadhaar',
  'aadhaarNumber',
  'aadhaarEncrypted',
  'mfaSecret',
  'encryptedSecret',
  'recoveryCodes',
  'refreshToken',
  'accessToken',
  'token',
]);

export function redactSensitiveObject(obj) {
  if (obj === null || obj === undefined) return obj;
  if (typeof obj !== 'object') return obj;
  if (Array.isArray(obj)) return obj.map(redactSensitiveObject);

  const out = {};
  for (const [k, v] of Object.entries(obj)) {
    if (SENSITIVE_KEYS.has(k)) {
      out[k] = '[REDACTED]';
    } else {
      out[k] = redactSensitiveObject(v);
    }
  }
  return out;
}

export async function recordAuditEvent({
  actor = null,
  action,
  resourceType,
  resourceId = null,
  resourceNumber = '',
  description,
  changes = null,
  result = 'SUCCESS',
  req = null,
  session = null,
}) {
  const logger = getLogger();
  const doc = {
    actorId: actor?.id || actor?._id || null,
    actorName: actor?.fullName || '',
    actorRole: actor?.role || 'SYSTEM',
    action,
    resourceType,
    resourceId,
    resourceNumber,
    description,
    changes: changes ? redactSensitiveObject(changes) : null,
    result,
    requestId: req?.requestId || '',
    ipAddress: req?.ip || req?.socket?.remoteAddress || '',
    userAgent: req?.headers?.['user-agent'] ? String(req.headers['user-agent']).slice(0, 250) : '',
    timestamp: new Date(),
  };

  try {
    if (session) {
      await AuditLog.create([doc], { session });
    } else {
      await AuditLog.create(doc);
    }
  } catch (err) {
    logger.error({ err, action, resourceType }, 'Failed to write audit log');
    throw err;
  }
}

export async function queryAuditLogs({
  actorId,
  actorRole,
  action,
  resourceType,
  result,
  fromDate,
  toDate,
  search,
  page = 1,
  limit = 25,
}) {
  const filter = {};
  if (actorId) filter.actorId = actorId;
  if (actorRole) filter.actorRole = actorRole;
  if (action) filter.action = action;
  if (resourceType) filter.resourceType = resourceType;
  if (result) filter.result = result;
  if (fromDate || toDate) {
    filter.timestamp = {};
    if (fromDate) filter.timestamp.$gte = new Date(fromDate);
    if (toDate) filter.timestamp.$lte = new Date(toDate);
  }
  if (search) {
    const safe = String(search).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    filter.$or = [
      { resourceNumber: { $regex: safe, $options: 'i' } },
      { description: { $regex: safe, $options: 'i' } },
      { actorName: { $regex: safe, $options: 'i' } },
    ];
  }

  const skip = (page - 1) * limit;
  const [items, total] = await Promise.all([
    AuditLog.find(filter)
      .sort({ timestamp: -1 })
      .skip(skip)
      .limit(limit)
      .populate('actorId', 'fullName email role')
      .lean(),
    AuditLog.countDocuments(filter),
  ]);

  return { items, total, page, limit };
}

export async function getAuditLogById(id) {
  return AuditLog.findById(id).populate('actorId', 'fullName email role').lean();
}
