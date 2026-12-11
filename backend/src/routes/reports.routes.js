import { Router } from 'express';
import { z } from 'zod';
import {
  listReportTemplates,
  previewReport,
  generateReportSnapshot,
  listReports,
  getReportById,
  getReportDownloadStream,
  createImmediateExport,
} from '../services/report.service.js';
import { authenticate } from '../middleware/auth.middleware.js';
import { requirePermission } from '../middleware/authorize.middleware.js';
import { validateRequest } from '../middleware/validate.middleware.js';
import { PERMISSIONS } from '../constants/index.js';
import { idParamSchema, objectIdSchema } from '../validators/schemas.js';
import { sendPaginated, sendSuccess } from '../utils/response.js';

const router = Router();
router.use(authenticate);

router.get('/report-templates', requirePermission(PERMISSIONS.REPORTS_READ), async (req, res, next) => {
  try {
    const templates = await listReportTemplates();
    sendSuccess(res, templates);
  } catch (err) {
    next(err);
  }
});

router.get('/reports', requirePermission(PERMISSIONS.REPORTS_READ), async (req, res, next) => {
  try {
    const page = Math.max(1, Number(req.query.page) || 1);
    const limit = Math.min(100, Math.max(1, Number(req.query.limit) || 20));
    const result = await listReports({
      resourceType: req.query.resourceType,
      resourceId: req.query.resourceId,
      page,
      limit,
    });
    sendPaginated(res, result.items, { page: result.page, limit: result.limit, total: result.total });
  } catch (err) {
    next(err);
  }
});

router.post(
  '/reports/preview',
  requirePermission(PERMISSIONS.REPORTS_READ),
  validateRequest({
    body: z.object({
      templateId: objectIdSchema,
      resourceType: z.enum(['PROPOSAL', 'PROPERTY']),
      resourceId: objectIdSchema,
      language: z.enum(['en', 'te', 'hi']).optional().default('en'),
      options: z
        .object({
          includePhotos: z.boolean().optional().default(true),
          includeLocation: z.boolean().optional().default(true),
        })
        .optional()
        .default({}),
    }),
  }),
  async (req, res, next) => {
    try {
      const preview = await previewReport(req.body);
      sendSuccess(res, preview);
    } catch (err) {
      next(err);
    }
  }
);

router.post(
  '/reports/generate',
  requirePermission(PERMISSIONS.REPORTS_GENERATE),
  validateRequest({
    body: z.object({
      templateId: objectIdSchema,
      resourceType: z.enum(['PROPOSAL', 'PROPERTY']),
      resourceId: objectIdSchema,
      format: z.enum(['PDF', 'DOCX']).optional().default('PDF'),
      language: z.enum(['en', 'te', 'hi']).optional().default('en'),
      asyncJob: z.boolean().optional().default(false),
      options: z
        .object({
          includePhotos: z.boolean().optional().default(true),
          includeLocation: z.boolean().optional().default(true),
        })
        .optional()
        .default({}),
    }),
  }),
  async (req, res, next) => {
    try {
      const snapshot = await generateReportSnapshot(req.body, req.user, req);
      sendSuccess(res, snapshot, req.body.asyncJob ? 202 : 201);
    } catch (err) {
      next(err);
    }
  }
);

router.get(
  '/reports/:id',
  requirePermission(PERMISSIONS.REPORTS_READ),
  validateRequest({ params: idParamSchema }),
  async (req, res, next) => {
    try {
      const doc = await getReportById(req.params.id);
      sendSuccess(res, doc);
    } catch (err) {
      next(err);
    }
  }
);

router.get(
  '/reports/:id/status',
  requirePermission(PERMISSIONS.REPORTS_READ),
  validateRequest({ params: idParamSchema }),
  async (req, res, next) => {
    try {
      const doc = await getReportById(req.params.id);
      sendSuccess(res, {
        id: String(doc._id),
        reportNumber: doc.reportNumber,
        status: doc.status,
        errorMessage: doc.errorMessage,
      });
    } catch (err) {
      next(err);
    }
  }
);

router.get(
  '/reports/:id/download',
  requirePermission(PERMISSIONS.REPORTS_DOWNLOAD),
  validateRequest({ params: idParamSchema }),
  async (req, res, next) => {
    try {
      const { buffer, fileName, mimeType } = await getReportDownloadStream(req.params.id, req.user, req);
      res.setHeader('Content-Type', mimeType);
      res.setHeader('Content-Disposition', `attachment; filename="${encodeURIComponent(fileName)}"`);
      res.setHeader('X-Content-Type-Options', 'nosniff');
      res.send(buffer);
    } catch (err) {
      next(err);
    }
  }
);

router.post(
  '/exports',
  requirePermission(PERMISSIONS.REPORTS_EXPORT),
  validateRequest({
    body: z.object({
      type: z.enum(['PROPOSALS', 'PROPERTIES', 'ALL', 'AUDIT']).default('PROPOSALS'),
      format: z.enum(['XLSX', 'CSV']).default('XLSX'),
      filters: z.record(z.any()).optional().default({}),
    }),
  }),
  async (req, res, next) => {
    try {
      // Restrict AUDIT export to users who also have audit.read
      if (req.body.type === 'AUDIT' && !req.user.permissions.includes(PERMISSIONS.AUDIT_READ)) {
        return res.status(403).json({
          success: false,
          error: { code: 'FORBIDDEN', message: 'Missing audit.read permission for audit export.' },
          requestId: req.requestId,
        });
      }
      const result = await createImmediateExport(req.body, req.user, req);
      res.setHeader('Content-Type', result.mimeType);
      res.setHeader('Content-Disposition', `attachment; filename="${encodeURIComponent(result.fileName)}"`);
      res.setHeader('X-Content-Type-Options', 'nosniff');
      res.send(result.buffer);
    } catch (err) {
      next(err);
    }
  }
);

export default router;
