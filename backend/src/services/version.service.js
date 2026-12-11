import { RecordVersion } from '../models/index.js';
import { redactSensitiveObject } from './audit.service.js';
import { decimalToString } from '../utils/decimal.js';

function sanitizeSnapshotForVersion(doc) {
  if (!doc) return {};
  const plain = typeof doc.toObject === 'function' ? doc.toObject() : { ...doc };
  const redacted = redactSensitiveObject(plain);

  // Convert Decimal128 objects to clean decimal strings for readable diffs
  const normalizeDecimals = (val) => {
    if (val === null || val === undefined) return val;
    if (val instanceof Date) return val.toISOString();
    if (typeof val === 'object' && val._bsontype === 'Decimal128') {
      return decimalToString(val);
    }
    if (typeof val === 'object' && val.$numberDecimal !== undefined) {
      return val.$numberDecimal;
    }
    if (Array.isArray(val)) return val.map(normalizeDecimals);
    if (typeof val === 'object') {
      if (val._bsontype === 'ObjectId') return String(val);
      const out = {};
      for (const [k, v] of Object.entries(val)) {
        out[k] = normalizeDecimals(v);
      }
      return out;
    }
    return val;
  };

  return normalizeDecimals(redacted);
}

const IGNORED_DIFF_KEYS = new Set(['updatedAt', 'createdAt', 'version', '__v', 'updatedBy']);

export function computeObjectDiff(prev, next, prefix = '') {
  const added = [];
  const removed = [];
  const updated = [];

  const prevObj = prev && typeof prev === 'object' ? prev : {};
  const nextObj = next && typeof next === 'object' ? next : {};
  const keys = new Set([...Object.keys(prevObj), ...Object.keys(nextObj)]);

  for (const key of keys) {
    if (IGNORED_DIFF_KEYS.has(key)) continue;
    const path = prefix ? `${prefix}.${key}` : key;
    const a = prevObj[key];
    const b = nextObj[key];

    if (a === undefined && b !== undefined) {
      added.push({ path, value: b });
    } else if (a !== undefined && b === undefined) {
      removed.push({ path, value: a });
    } else if (JSON.stringify(a) !== JSON.stringify(b)) {
      if (
        a &&
        b &&
        typeof a === 'object' &&
        typeof b === 'object' &&
        !Array.isArray(a) &&
        !Array.isArray(b)
      ) {
        const nested = computeObjectDiff(a, b, path);
        added.push(...nested.added);
        removed.push(...nested.removed);
        updated.push(...nested.updated);
      } else {
        updated.push({ path, from: a, to: b });
      }
    }
  }

  return { added, removed, updated };
}

export async function createRecordVersion({
  resourceType,
  resourceId,
  resourceNumber,
  version,
  previousDoc = null,
  currentDoc,
  changeSummary = '',
  modifiedBy,
  session = null,
}) {
  const snapshot = sanitizeSnapshotForVersion(currentDoc);
  const prevSnapshot = previousDoc ? sanitizeSnapshotForVersion(previousDoc) : null;
  const diff = prevSnapshot ? computeObjectDiff(prevSnapshot, snapshot) : { added: [], removed: [], updated: [] };

  const entry = {
    resourceType,
    resourceId,
    resourceNumber,
    version,
    changeSummary:
      changeSummary ||
      (prevSnapshot
        ? `Updated (${diff.updated.length} changed, ${diff.added.length} added, ${diff.removed.length} removed)`
        : 'Initial record version'),
    diff,
    snapshot,
    modifiedBy,
    modifiedAt: new Date(),
  };

  if (session) {
    const [created] = await RecordVersion.create([entry], { session });
    return created;
  }
  return RecordVersion.create(entry);
}

export async function listRecordVersions(resourceType, resourceId) {
  return RecordVersion.find({ resourceType, resourceId })
    .sort({ version: -1 })
    .populate('modifiedBy', 'fullName email role')
    .lean();
}
