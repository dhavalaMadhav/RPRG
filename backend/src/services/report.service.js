import crypto from 'crypto';
import { ReportTemplate, ReportSnapshot } from '../models/index.js';
import { generateNextNumber } from './sequence.service.js';
import {
  buildCanonicalPropertyReportData,
  buildCanonicalProposalReportData,
} from '../reports/builders/reportDataBuilder.js';
import { generatePdfBuffer, renderReportHtml } from '../reports/pdf/pdfGenerator.js';
import { generateWordBuffer } from '../reports/word/wordGenerator.js';
import { generateExportWorkbook } from '../reports/excel/excelExporter.js';
import { getStorageAdapter } from '../storage/storageAdapter.js';
import { recordAuditEvent } from './audit.service.js';
import { enqueueJob } from './job.service.js';
import { AUDIT_ACTIONS, JOB_TYPES } from '../constants/index.js';
import { BadRequestError, NotFoundError } from '../utils/errors.js';

export async function listReportTemplates() {
  return ReportTemplate.find({ isActive: true }).sort({ code: 1 }).lean();
}

export async function previewReport({ templateId, resourceType, resourceId, language = 'en', options = {} }) {
  const template = await ReportTemplate.findById(templateId).lean();
  if (!template) throw new NotFoundError('Report template not found.');

  const snapshotData =
    resourceType === 'PROPERTY'
      ? await buildCanonicalPropertyReportData(resourceId, options)
      : await buildCanonicalProposalReportData(resourceId, options);

  const html = await renderReportHtml({
    snapshotData,
    templateCode: template.code,
    language,
    reportNumber: 'PREVIEW',
    generatedAt: new Date(),
    generatedByName: 'Preview Mode',
  });

  return { template, snapshotData, html };
}

export async function renderSnapshotFile(snapshot, actorName) {
  const template = await ReportTemplate.findById(snapshot.templateId).lean();
  let buffer;
  let mimeType;
  let ext;

  const resolvedOrientation =
    template?.code === 'PROV_PROPERTY_FORM' || template?.code === 'PROV_LOAN_PROPOSAL_FORM'
      ? 'landscape'
      : template?.orientation || 'landscape';

  if (snapshot.format === 'PDF') {
    buffer = await generatePdfBuffer({
      snapshotData: snapshot.snapshotData,
      templateCode: snapshot.templateCode,
      orientation: resolvedOrientation,
      language: snapshot.language,
      reportNumber: snapshot.reportNumber,
      generatedAt: snapshot.generatedAt,
      generatedByName: actorName,
    });
    mimeType = 'application/pdf';
    ext = 'pdf';
  } else if (snapshot.format === 'DOCX') {
    buffer = await generateWordBuffer({
      snapshotData: snapshot.snapshotData,
      templateCode: snapshot.templateCode,
      orientation: resolvedOrientation,
      language: snapshot.language,
      reportNumber: snapshot.reportNumber,
      generatedAt: snapshot.generatedAt,
      generatedByName: actorName,
    });
    mimeType = 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';
    ext = 'docx';
  } else {
    throw new BadRequestError(`Unsupported report format: ${snapshot.format}`);
  }

  const checksum = crypto.createHash('sha256').update(buffer).digest('hex');
  const safeFileName = `${snapshot.reportNumber.replace(/\//g, '_')}.${ext}`;
  const storageKey = `reports/${snapshot._id}/${safeFileName}`;
  const storage = getStorageAdapter();
  await storage.putBuffer(storageKey, buffer, mimeType);

  snapshot.fileStorageKey = storageKey;
  snapshot.fileName = safeFileName;
  snapshot.mimeType = mimeType;
  snapshot.sizeBytes = buffer.length;
  snapshot.checksum = checksum;
  snapshot.status = 'READY';
  await snapshot.save();
  return snapshot;
}

export async function generateReportSnapshot(
  {
    templateId,
    resourceType,
    resourceId,
    format = 'PDF',
    language = 'en',
    options = { includePhotos: true, includeLocation: true },
    asyncJob = false,
  },
  actor,
  req
) {
  const template = await ReportTemplate.findById(templateId).lean();
  if (!template) throw new NotFoundError('Report template not found.');

  // Freeze canonical source data BEFORE rendering so future edits never mutate issued report
  const snapshotData =
    resourceType === 'PROPERTY'
      ? await buildCanonicalPropertyReportData(resourceId, options)
      : await buildCanonicalProposalReportData(resourceId, options);

  const reportNumber = await generateNextNumber('RPRG/RPT');

  const snapshot = await ReportSnapshot.create({
    reportNumber,
    templateId: template._id,
    templateCode: template.code,
    templateName: template.name,
    templateVersion: template.templateVersion,
    sourceRecords: [
      {
        resourceType,
        resourceId,
        resourceNumber: snapshotData.resourceNumber,
        version: snapshotData.version,
      },
    ],
    snapshotData,
    options,
    language,
    format,
    status: asyncJob ? 'QUEUED' : 'GENERATING',
    generatedBy: actor.id,
    generatedAt: new Date(),
  });

  if (asyncJob) {
    await enqueueJob({
      type: JOB_TYPES.GENERATE_REPORT,
      payload: {
        snapshotId: String(snapshot._id),
        actorName: actor.fullName,
      },
      idempotencyKey: `report:${snapshot._id}`,
    });
  } else {
    try {
      await renderSnapshotFile(snapshot, actor.fullName);
    } catch (err) {
      snapshot.status = 'FAILED';
      snapshot.errorMessage = err.message;
      await snapshot.save();
      throw err;
    }
  }

  await recordAuditEvent({
    actor,
    action: AUDIT_ACTIONS.GENERATE_REPORT,
    resourceType: 'REPORT',
    resourceId: snapshot._id,
    resourceNumber: snapshot.reportNumber,
    description: `Generated ${format} report ${snapshot.reportNumber} (${template.name}) for ${snapshotData.resourceNumber}`,
    req,
  });

  return snapshot.toObject();
}

export async function listReports({ resourceType, resourceId, page = 1, limit = 20 }) {
  const filter = {};
  if (resourceType) filter['sourceRecords.resourceType'] = resourceType;
  if (resourceId) filter['sourceRecords.resourceId'] = resourceId;

  const skip = (page - 1) * limit;
  const [items, total] = await Promise.all([
    ReportSnapshot.find(filter)
      .sort({ generatedAt: -1 })
      .skip(skip)
      .limit(limit)
      .select('-snapshotData')
      .populate('generatedBy', 'fullName email')
      .lean(),
    ReportSnapshot.countDocuments(filter),
  ]);

  return { items, total, page, limit };
}

export async function getReportById(id) {
  const doc = await ReportSnapshot.findById(id)
    .populate('generatedBy', 'fullName email')
    .lean();
  if (!doc) throw new NotFoundError('Report not found.');
  return doc;
}

export async function getReportDownloadStream(id, actor, req) {
  const doc = await ReportSnapshot.findById(id).lean();
  if (!doc) throw new NotFoundError('Report not found.');
  if (doc.status !== 'READY' || !doc.fileStorageKey) {
    throw new BadRequestError(`Report is not ready for download (status: ${doc.status}).`);
  }

  await recordAuditEvent({
    actor,
    action: AUDIT_ACTIONS.DOWNLOAD_FILE,
    resourceType: 'REPORT',
    resourceId: doc._id,
    resourceNumber: doc.reportNumber,
    description: `Downloaded report ${doc.reportNumber} (${doc.format})`,
    req,
  });

  const storage = getStorageAdapter();
  const buffer = await storage.getBuffer(doc.fileStorageKey);
  return {
    buffer,
    fileName: doc.fileName,
    mimeType: doc.mimeType,
  };
}

export async function createImmediateExport({ type = 'PROPOSALS', format = 'XLSX', filters = {} }, actor, req) {
  const result = await generateExportWorkbook({ type, format, filters });
  await recordAuditEvent({
    actor,
    action: AUDIT_ACTIONS.EXPORT,
    resourceType: type,
    description: `Exported ${type} register as ${format}`,
    req,
  });

  const stamp = new Date().toISOString().slice(0, 10);
  return {
    ...result,
    fileName: `RPRG_${type}_${stamp}.${result.extension}`,
  };
}
