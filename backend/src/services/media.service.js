import path from 'path';
import { v4 as uuidv4 } from 'uuid';
import {
  MediaFile,
  DocumentRecord,
  Property,
  LoanProposal,
} from '../models/index.js';
import { getStorageAdapter } from '../storage/storageAdapter.js';
import { enqueueJob } from './job.service.js';
import { recordAuditEvent } from './audit.service.js';
import { getEnv } from '../config/env.js';
import {
  AUDIT_ACTIONS,
  JOB_TYPES,
  MEDIA_STATUS,
  PROPERTY_MEDIA_LIMITS,
} from '../constants/index.js';
import {
  BadRequestError,
  ForbiddenError,
  NotFoundError,
  PayloadTooLargeError,
  ValidationError,
} from '../utils/errors.js';

const ALLOWED_IMAGE_MIMES = new Set(['image/jpeg', 'image/png', 'image/webp']);
const ALLOWED_VIDEO_MIMES = new Set(['video/mp4', 'video/quicktime', 'video/webm']);
const ALLOWED_DOC_MIMES = new Set([
  'application/pdf',
  'application/msword',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'image/jpeg',
  'image/png',
]);

async function assertTargetResourceExists(resourceType, resourceId) {
  if (resourceType === 'PROPERTY') {
    const p = await Property.findOne({ _id: resourceId, deletedAt: null }).select('_id propertyNumber').lean();
    if (!p) throw new NotFoundError('Property not found.');
    return p;
  }
  if (resourceType === 'PROPOSAL') {
    const p = await LoanProposal.findOne({ _id: resourceId, deletedAt: null }).select('_id proposalNumber').lean();
    if (!p) throw new NotFoundError('Loan proposal not found.');
    return p;
  }
  throw new BadRequestError('Unsupported resource type for media upload.');
}

function validateFilePolicy({ kind, mimeType, sizeBytes }) {
  const env = getEnv();
  if (kind === 'IMAGE') {
    if (!ALLOWED_IMAGE_MIMES.has(mimeType)) {
      throw new ValidationError('Unsupported image type. Allowed: JPEG, PNG, WebP.');
    }
    const maxBytes = env.MAX_IMAGE_SIZE_MB * 1024 * 1024;
    if (sizeBytes > maxBytes) {
      throw new PayloadTooLargeError(`Image exceeds maximum allowed size (${env.MAX_IMAGE_SIZE_MB} MB).`);
    }
  } else if (kind === 'VIDEO') {
    if (!ALLOWED_VIDEO_MIMES.has(mimeType)) {
      throw new ValidationError('Unsupported video type. Allowed: MP4, MOV, WebM.');
    }
    const maxBytes = env.MAX_VIDEO_SIZE_MB * 1024 * 1024;
    if (sizeBytes > maxBytes) {
      throw new PayloadTooLargeError(`Video exceeds maximum allowed size (${env.MAX_VIDEO_SIZE_MB} MB).`);
    }
  } else if (kind === 'DOCUMENT') {
    if (!ALLOWED_DOC_MIMES.has(mimeType)) {
      throw new ValidationError('Unsupported document type. Allowed: PDF, DOC, DOCX, JPEG, PNG.');
    }
    const maxBytes = env.MAX_DOCUMENT_SIZE_MB * 1024 * 1024;
    if (sizeBytes > maxBytes) {
      throw new PayloadTooLargeError(`Document exceeds maximum allowed size (${env.MAX_DOCUMENT_SIZE_MB} MB).`);
    }
  } else {
    throw new BadRequestError('Invalid upload kind.');
  }
}

export async function initiateUpload(
  {
    resourceType,
    resourceId,
    kind, // 'IMAGE' | 'VIDEO' | 'DOCUMENT'
    originalFileName,
    mimeType,
    sizeBytes,
    totalParts = 1,
    caption = '',
    description = '',
    categoryId = null,
    categoryLabel = 'Supporting Document',
  },
  actor,
  req
) {
  await assertTargetResourceExists(resourceType, resourceId);
  validateFilePolicy({ kind, mimeType, sizeBytes: Number(sizeBytes) });

  // Atomic quota check for property images (50) and videos (10)
  if (resourceType === 'PROPERTY' && (kind === 'IMAGE' || kind === 'VIDEO')) {
    const activeCount = await MediaFile.countDocuments({
      resourceType: 'PROPERTY',
      resourceId,
      mediaType: kind,
      deletedAt: null,
      status: { $nin: [MEDIA_STATUS.INFECTED, MEDIA_STATUS.FAILED, MEDIA_STATUS.ARCHIVED] },
    });
    const limit = kind === 'IMAGE' ? PROPERTY_MEDIA_LIMITS.MAX_IMAGES : PROPERTY_MEDIA_LIMITS.MAX_VIDEOS;
    if (activeCount >= limit) {
      throw new ValidationError(
        `Property has reached the maximum limit of ${limit} active ${kind.toLowerCase()}s.`
      );
    }
  }

  const uploadId = uuidv4();
  const ext = path.extname(originalFileName || '').toLowerCase().replace(/[^a-z0-9.]/g, '') || '';
  const storageKey = `${resourceType.toLowerCase()}/${resourceId}/${kind.toLowerCase()}/${uploadId}${ext}`;
  const expiresAt = new Date(Date.now() + 2 * 60 * 60 * 1000);

  const common = {
    resourceType,
    resourceId,
    originalFileName: path.basename(String(originalFileName || 'file')),
    storageKey,
    declaredMimeType: mimeType,
    sizeBytes: Number(sizeBytes),
    caption: String(caption || '').trim(),
    description: String(description || '').trim(),
    status: MEDIA_STATUS.PENDING_UPLOAD,
    uploadSession: {
      uploadId,
      totalParts: Number(totalParts) || 1,
      receivedParts: [],
      expiresAt,
    },
    uploadedBy: actor.id,
  };

  let record;
  if (kind === 'DOCUMENT') {
    record = await DocumentRecord.create({
      ...common,
      categoryId: categoryId || null,
      categoryLabel: String(categoryLabel || 'Supporting Document').trim(),
    });
  } else {
    record = await MediaFile.create({
      ...common,
      mediaType: kind,
    });
  }

  return {
    uploadId,
    recordId: String(record._id),
    kind,
    storageDriver: getEnv().STORAGE_DRIVER,
    totalParts: record.uploadSession.totalParts,
    expiresAt,
  };
}

async function findRecordByUploadId(uploadId) {
  let record = await MediaFile.findOne({ 'uploadSession.uploadId': uploadId, deletedAt: null });
  let kind = record ? record.mediaType : null;
  if (!record) {
    record = await DocumentRecord.findOne({ 'uploadSession.uploadId': uploadId, deletedAt: null });
    kind = record ? 'DOCUMENT' : null;
  }
  if (!record) throw new NotFoundError('Upload session not found.');
  return { record, kind };
}

export async function uploadPart({ uploadId, partNumber, buffer }) {
  const { record } = await findRecordByUploadId(uploadId);
  if (
    record.status !== MEDIA_STATUS.PENDING_UPLOAD &&
    record.status !== MEDIA_STATUS.UPLOADING
  ) {
    throw new BadRequestError('Upload session is no longer accepting parts.');
  }

  const partNum = Number(partNumber);
  if (!Number.isInteger(partNum) || partNum < 1 || partNum > record.uploadSession.totalParts) {
    throw new BadRequestError('Invalid part number.');
  }

  const storage = getStorageAdapter();
  await storage.putPart(uploadId, partNum, buffer);

  if (!record.uploadSession.receivedParts.includes(partNum)) {
    record.uploadSession.receivedParts.push(partNum);
  }
  record.status = MEDIA_STATUS.UPLOADING;
  await record.save();

  return {
    uploadId,
    partNumber: partNum,
    receivedParts: record.uploadSession.receivedParts,
    totalParts: record.uploadSession.totalParts,
  };
}

export async function getUploadStatus(uploadId) {
  const { record, kind } = await findRecordByUploadId(uploadId);
  return {
    uploadId,
    recordId: String(record._id),
    kind,
    status: record.status,
    receivedParts: record.uploadSession.receivedParts,
    totalParts: record.uploadSession.totalParts,
    failureReason: record.failureReason,
  };
}

export async function completeUpload({ uploadId }, actor, req) {
  const { record, kind } = await findRecordByUploadId(uploadId);
  const totalParts = record.uploadSession.totalParts || 1;
  if (record.uploadSession.receivedParts.length < totalParts) {
    throw new BadRequestError(
      `Missing upload parts. Received ${record.uploadSession.receivedParts.length} of ${totalParts}.`
    );
  }

  const storage = getStorageAdapter();
  const { sizeBytes, checksum } = await storage.assembleParts(uploadId, totalParts, record.storageKey);

  // Verify actual assembled file size against configured policy
  validateFilePolicy({ kind, mimeType: record.declaredMimeType, sizeBytes });

  record.sizeBytes = sizeBytes;
  record.checksum = checksum;
  record.status = MEDIA_STATUS.UPLOADED;
  await record.save();

  await enqueueJob({
    type: JOB_TYPES.SCAN_AND_PROCESS_MEDIA,
    payload: {
      recordId: String(record._id),
      kind,
    },
    idempotencyKey: `scan:${record._id}:${checksum}`,
  });

  await recordAuditEvent({
    actor,
    action: AUDIT_ACTIONS.UPLOAD_FILE,
    resourceType: kind === 'DOCUMENT' ? 'DOCUMENT' : 'MEDIA',
    resourceId: record._id,
    description: `Uploaded ${record.originalFileName} (${sizeBytes} bytes) queued for malware scan`,
    req,
  });

  return record;
}

export async function abortUpload({ uploadId }) {
  const { record } = await findRecordByUploadId(uploadId);
  const storage = getStorageAdapter();
  await storage.abortUpload(uploadId);
  record.status = MEDIA_STATUS.ARCHIVED;
  record.deletedAt = new Date();
  await record.save();
  return { aborted: true };
}

export async function listResourceMedia(resourceType, resourceId) {
  return MediaFile.find({
    resourceType,
    resourceId,
    deletedAt: null,
  })
    .sort({ createdAt: -1 })
    .populate('uploadedBy', 'fullName')
    .lean();
}

export async function listResourceDocuments(resourceType, resourceId) {
  return DocumentRecord.find({
    resourceType,
    resourceId,
    deletedAt: null,
  })
    .sort({ createdAt: -1 })
    .populate('uploadedBy', 'fullName')
    .lean();
}

export async function getProtectedFileForAccess({ id, isDocument = false, variant = 'original' }, actor, req) {
  const Model = isDocument ? DocumentRecord : MediaFile;
  const file = await Model.findOne({ _id: id, deletedAt: null }).lean();
  if (!file) throw new NotFoundError('File record not found.');

  // Enforce malware scan gate: files are NEVER downloadable until CLEAN
  if (file.status !== MEDIA_STATUS.CLEAN) {
    throw new ForbiddenError(
      `File is not available for access (current status: ${file.status}).`,
      'FILE_NOT_CLEAN'
    );
  }

  let key = file.storageKey;
  let mimeType = file.detectedMimeType || file.declaredMimeType;
  if (!isDocument && variant === 'thumbnail' && file.thumbnailKey) {
    key = file.thumbnailKey;
    mimeType = 'image/webp';
  } else if (!isDocument && variant === 'preview' && file.previewKey) {
    key = file.previewKey;
    mimeType = file.mediaType === 'IMAGE' ? 'image/webp' : 'video/mp4';
  }

  if (variant === 'original') {
    await recordAuditEvent({
      actor,
      action: AUDIT_ACTIONS.DOWNLOAD_FILE,
      resourceType: isDocument ? 'DOCUMENT' : 'MEDIA',
      resourceId: file._id,
      description: `Accessed ${file.originalFileName}`,
      req,
    });
  }

  return { file, key, mimeType };
}

export async function archiveMediaOrDocument({ id, isDocument = false }, actor, req) {
  const Model = isDocument ? DocumentRecord : MediaFile;
  const file = await Model.findOne({ _id: id, deletedAt: null });
  if (!file) throw new NotFoundError('File not found.');

  file.status = MEDIA_STATUS.ARCHIVED;
  file.deletedAt = new Date();
  file.deletedBy = actor.id;
  await file.save();

  await recordAuditEvent({
    actor,
    action: AUDIT_ACTIONS.ARCHIVE_FILE,
    resourceType: isDocument ? 'DOCUMENT' : 'MEDIA',
    resourceId: file._id,
    description: `Archived file ${file.originalFileName}`,
    req,
  });
  return { archived: true };
}
