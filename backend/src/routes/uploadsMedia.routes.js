import express, { Router } from 'express';
import { z } from 'zod';
import {
  initiateUpload,
  uploadPart,
  getUploadStatus,
  completeUpload,
  abortUpload,
  getProtectedFileForAccess,
  archiveMediaOrDocument,
} from '../services/media.service.js';
import { MediaFile, DocumentRecord } from '../models/index.js';
import { getStorageAdapter } from '../storage/storageAdapter.js';
import { authenticate } from '../middleware/auth.middleware.js';
import { requireAnyPermission, requirePermission } from '../middleware/authorize.middleware.js';
import { validateRequest } from '../middleware/validate.middleware.js';
import { PERMISSIONS } from '../constants/index.js';
import { idParamSchema, objectIdSchema } from '../validators/schemas.js';
import { sendSuccess } from '../utils/response.js';
import { BadRequestError, NotFoundError } from '../utils/errors.js';

const router = Router();
router.use(authenticate);

router.post(
  '/uploads/initiate',
  requireAnyPermission([PERMISSIONS.MEDIA_UPLOAD, PERMISSIONS.DOCUMENTS_UPLOAD]),
  validateRequest({
    body: z.object({
      resourceType: z.enum(['PROPERTY', 'PROPOSAL']),
      resourceId: objectIdSchema,
      kind: z.enum(['IMAGE', 'VIDEO', 'DOCUMENT']),
      originalFileName: z.string().trim().min(1).max(255),
      mimeType: z.string().trim().min(3).max(120),
      sizeBytes: z.number().int().positive(),
      totalParts: z.number().int().min(1).max(500).optional().default(1),
      caption: z.string().trim().max(300).optional().default(''),
      description: z.string().trim().max(600).optional().default(''),
      categoryId: objectIdSchema.optional().nullable(),
      categoryLabel: z.string().trim().max(160).optional().default('Supporting Document'),
    }),
  }),
  async (req, res, next) => {
    try {
      const session = await initiateUpload(req.body, req.user, req);
      sendSuccess(res, session, 201);
    } catch (err) {
      next(err);
    }
  }
);

router.post(
  '/uploads/:id/parts',
  requireAnyPermission([PERMISSIONS.MEDIA_UPLOAD, PERMISSIONS.DOCUMENTS_UPLOAD]),
  express.raw({ type: 'application/octet-stream', limit: '25mb' }),
  async (req, res, next) => {
    try {
      const partNumber = Number(req.query.partNumber || req.headers['x-part-number'] || 1);
      if (!Buffer.isBuffer(req.body) || req.body.length === 0) {
        throw new BadRequestError('Binary chunk body (application/octet-stream) is required.');
      }
      const result = await uploadPart({
        uploadId: req.params.id,
        partNumber,
        buffer: req.body,
      });
      sendSuccess(res, result);
    } catch (err) {
      next(err);
    }
  }
);

router.get(
  '/uploads/:id/status',
  requireAnyPermission([PERMISSIONS.MEDIA_READ, PERMISSIONS.DOCUMENTS_READ]),
  async (req, res, next) => {
    try {
      const status = await getUploadStatus(req.params.id);
      sendSuccess(res, status);
    } catch (err) {
      next(err);
    }
  }
);

router.post(
  '/uploads/:id/complete',
  requireAnyPermission([PERMISSIONS.MEDIA_UPLOAD, PERMISSIONS.DOCUMENTS_UPLOAD]),
  async (req, res, next) => {
    try {
      const record = await completeUpload({ uploadId: req.params.id }, req.user, req);
      sendSuccess(res, record, 202);
    } catch (err) {
      next(err);
    }
  }
);

router.post(
  '/uploads/:id/abort',
  requireAnyPermission([PERMISSIONS.MEDIA_UPLOAD, PERMISSIONS.DOCUMENTS_UPLOAD]),
  async (req, res, next) => {
    try {
      const result = await abortUpload({ uploadId: req.params.id });
      sendSuccess(res, result);
    } catch (err) {
      next(err);
    }
  }
);

router.get(
  '/media/:id',
  requirePermission(PERMISSIONS.MEDIA_READ),
  validateRequest({ params: idParamSchema }),
  async (req, res, next) => {
    try {
      const doc = await MediaFile.findOne({ _id: req.params.id, deletedAt: null }).lean();
      if (!doc) throw new NotFoundError('Media item not found.');
      sendSuccess(res, { ...doc, id: String(doc._id) });
    } catch (err) {
      next(err);
    }
  }
);

router.get(
  '/media/:id/access',
  requirePermission(PERMISSIONS.MEDIA_READ),
  validateRequest({ params: idParamSchema }),
  async (req, res, next) => {
    try {
      const variant = req.query.variant || 'original';
      const { file, key, mimeType } = await getProtectedFileForAccess(
        { id: req.params.id, isDocument: false, variant },
        req.user,
        req
      );
      const storage = getStorageAdapter();
      const buffer = await storage.getBuffer(key);
      res.setHeader('Content-Type', mimeType);
      res.setHeader('Content-Disposition', `inline; filename="${encodeURIComponent(file.originalFileName)}"`);
      res.setHeader('X-Content-Type-Options', 'nosniff');
      res.send(buffer);
    } catch (err) {
      next(err);
    }
  }
);

router.patch(
  '/media/:id',
  requirePermission(PERMISSIONS.MEDIA_UPLOAD),
  validateRequest({
    params: idParamSchema,
    body: z.object({
      caption: z.string().trim().max(300).optional(),
      description: z.string().trim().max(600).optional(),
    }),
  }),
  async (req, res, next) => {
    try {
      const doc = await MediaFile.findOneAndUpdate(
        { _id: req.params.id, deletedAt: null },
        { $set: req.body },
        { new: true }
      ).lean();
      if (!doc) throw new NotFoundError('Media item not found.');
      sendSuccess(res, { ...doc, id: String(doc._id) });
    } catch (err) {
      next(err);
    }
  }
);

router.delete(
  '/media/:id',
  requirePermission(PERMISSIONS.MEDIA_ARCHIVE),
  validateRequest({ params: idParamSchema }),
  async (req, res, next) => {
    try {
      const result = await archiveMediaOrDocument({ id: req.params.id, isDocument: false }, req.user, req);
      sendSuccess(res, result);
    } catch (err) {
      next(err);
    }
  }
);

router.get(
  '/documents/:id',
  requirePermission(PERMISSIONS.DOCUMENTS_READ),
  validateRequest({ params: idParamSchema }),
  async (req, res, next) => {
    try {
      const doc = await DocumentRecord.findOne({ _id: req.params.id, deletedAt: null }).lean();
      if (!doc) throw new NotFoundError('Document not found.');
      sendSuccess(res, { ...doc, id: String(doc._id) });
    } catch (err) {
      next(err);
    }
  }
);

router.get(
  '/documents/:id/access',
  requirePermission(PERMISSIONS.DOCUMENTS_READ),
  validateRequest({ params: idParamSchema }),
  async (req, res, next) => {
    try {
      const { file, key, mimeType } = await getProtectedFileForAccess(
        { id: req.params.id, isDocument: true, variant: 'original' },
        req.user,
        req
      );
      const storage = getStorageAdapter();
      const buffer = await storage.getBuffer(key);
      res.setHeader('Content-Type', mimeType);
      res.setHeader('Content-Disposition', `attachment; filename="${encodeURIComponent(file.originalFileName)}"`);
      res.setHeader('X-Content-Type-Options', 'nosniff');
      res.send(buffer);
    } catch (err) {
      next(err);
    }
  }
);

router.delete(
  '/documents/:id',
  requirePermission(PERMISSIONS.DOCUMENTS_ARCHIVE),
  validateRequest({ params: idParamSchema }),
  async (req, res, next) => {
    try {
      const result = await archiveMediaOrDocument({ id: req.params.id, isDocument: true }, req.user, req);
      sendSuccess(res, result);
    } catch (err) {
      next(err);
    }
  }
);

export default router;
