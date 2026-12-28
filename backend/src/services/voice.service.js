import crypto from 'crypto';
import mongoose from 'mongoose';
import { fileTypeFromBuffer } from 'file-type';
import {
  VoiceSession,
  Property,
  LoanProposal,
} from '../models/index.js';
import {
  AUDIT_ACTIONS,
  VOICE_NOTE_CATEGORIES,
  VOICE_SUPPORTED_LANGUAGES,
} from '../constants/index.js';
import { recordAuditEvent } from './audit.service.js';
import {
  extractDocumentWithGemini,
  generateStructuredNotesWithGemini,
  splitTextIntoChunks,
  summarizeDocumentWithGemini,
  synthesizeSpeechSegmentWithGemini,
  transcribeAudioWithGemini,
  translateContentWithGemini,
} from './gemini.service.js';
import {
  deleteVoiceFile,
  getVoiceFileBuffer,
  openVoiceFileStream,
  putVoiceFile,
} from './voiceStorage.service.js';
import { assertRecordAccess, buildRecordScopeFilter } from '../security/permissions/rbac.js';
import { renderCustomHtmlToPdf } from '../reports/pdf/pdfGenerator.js';
import {
  BadRequestError,
  NotFoundError,
  PayloadTooLargeError,
  ValidationError,
} from '../utils/errors.js';

const MAX_DOCUMENT_BYTES = 25 * 1024 * 1024;
const MAX_RECORDING_BYTES = 25 * 1024 * 1024;

const ALLOWED_DOCUMENT_MIMES = new Set([
  'application/pdf',
  'application/msword',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'text/plain',
  'image/jpeg',
  'image/jpg',
  'image/png',
  'image/webp',
  'image/tiff',
]);

const ALLOWED_AUDIO_MIMES = new Set([
  'audio/webm',
  'video/webm',
  'audio/ogg',
  'audio/mp4',
  'audio/mpeg',
  'audio/mp3',
  'audio/wav',
  'audio/x-wav',
  'audio/wave',
]);

function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function generateSessionCode() {
  const now = new Date();
  const ymd = `${now.getFullYear()}${String(now.getMonth() + 1).padStart(2, '0')}${String(
    now.getDate()
  ).padStart(2, '0')}`;
  const rand = crypto.randomBytes(3).toString('hex').toUpperCase();
  return `VS-${ymd}-${rand}`;
}

function sanitizeFileName(name, fallback = 'file') {
  const cleaned = String(name || fallback)
    .replace(/[/\\?%*:|"<>]/g, '_')
    .trim();
  return cleaned.slice(0, 180) || fallback;
}

function getLanguageLabel(code) {
  if (!code || code === 'auto') return 'Auto-detect';
  return (
    VOICE_SUPPORTED_LANGUAGES.find((l) => l.code === code || l.shortCode === code)?.label || code
  );
}

function resolveDocMime(fileName, declaredMime, detectedMime) {
  const ext = String(fileName || '').toLowerCase();
  if (detectedMime && ALLOWED_DOCUMENT_MIMES.has(detectedMime)) {
    return detectedMime;
  }
  if (declaredMime && ALLOWED_DOCUMENT_MIMES.has(declaredMime)) {
    // Allow declared text/doc when magic bytes show zip (docx) or cfb (doc) or plain text
    if (
      declaredMime === 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' &&
      (!detectedMime || detectedMime === 'application/zip')
    ) {
      return declaredMime;
    }
    if (
      declaredMime === 'application/msword' &&
      (!detectedMime || detectedMime === 'application/x-cfb')
    ) {
      return declaredMime;
    }
    return declaredMime;
  }
  if (ext.endsWith('.txt')) return 'text/plain';
  if (ext.endsWith('.docx') && (!detectedMime || detectedMime === 'application/zip')) {
    return 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';
  }
  if (ext.endsWith('.doc') && (!detectedMime || detectedMime === 'application/x-cfb')) {
    return 'application/msword';
  }
  if (ext.endsWith('.pdf') && detectedMime === 'application/pdf') return 'application/pdf';
  return '';
}

function resolveAudioMime(fileName, declaredMime, detectedMime) {
  const normDeclared = String(declaredMime || '')
    .split(';')[0]
    .trim()
    .toLowerCase();
  if (detectedMime && ALLOWED_AUDIO_MIMES.has(detectedMime)) {
    return detectedMime === 'video/webm' ? 'audio/webm' : detectedMime;
  }
  if (normDeclared && ALLOWED_AUDIO_MIMES.has(normDeclared)) {
    return normDeclared === 'video/webm' ? 'audio/webm' : normDeclared;
  }
  const ext = String(fileName || '').toLowerCase();
  if (ext.endsWith('.webm')) return 'audio/webm';
  if (ext.endsWith('.ogg')) return 'audio/ogg';
  if (ext.endsWith('.wav')) return 'audio/wav';
  if (ext.endsWith('.mp3')) return 'audio/mpeg';
  if (ext.endsWith('.m4a') || ext.endsWith('.mp4')) return 'audio/mp4';
  return '';
}

async function resolveLinkedRecords({ linkedPropertyId, linkedProposalId }) {
  const result = { property: null, proposal: null };
  if (linkedPropertyId) {
    const prop = await Property.findOne({ _id: linkedPropertyId, isArchived: { $ne: true } })
      .select('propertyCode propertyType village mandal district')
      .lean();
    if (!prop) throw new ValidationError('Selected property record was not found.');
    result.property = prop;
  }
  if (linkedProposalId) {
    const prop = await LoanProposal.findOne({ _id: linkedProposalId, isArchived: { $ne: true } })
      .select('proposalNumber applicantName bankName status')
      .lean();
    if (!prop) throw new ValidationError('Selected loan proposal record was not found.');
    result.proposal = prop;
  }
  return result;
}

export function serializeVoiceSession(doc, { summaryOnly = false } = {}) {
  const raw = doc?.toObject ? doc.toObject() : { ...doc };
  const serialized = {
    id: String(raw._id),
    sessionCode: raw.sessionCode,
    title: raw.title,
    status: raw.status,
    linkedPropertyId: raw.linkedPropertyId?._id
      ? String(raw.linkedPropertyId._id)
      : raw.linkedPropertyId
        ? String(raw.linkedPropertyId)
        : null,
    linkedProperty: raw.linkedPropertyId?._id
      ? {
          id: String(raw.linkedPropertyId._id),
          propertyCode: raw.linkedPropertyId.propertyCode,
          propertyType: raw.linkedPropertyId.propertyType,
          location: [raw.linkedPropertyId.village, raw.linkedPropertyId.mandal, raw.linkedPropertyId.district]
            .filter(Boolean)
            .join(', '),
        }
      : null,
    linkedProposalId: raw.linkedProposalId?._id
      ? String(raw.linkedProposalId._id)
      : raw.linkedProposalId
        ? String(raw.linkedProposalId)
        : null,
    linkedProposal: raw.linkedProposalId?._id
      ? {
          id: String(raw.linkedProposalId._id),
          proposalNumber: raw.linkedProposalId.proposalNumber,
          applicantName: raw.linkedProposalId.applicantName,
          bankName: raw.linkedProposalId.bankName,
        }
      : null,
    consentConfirmedAt: raw.consentConfirmedAt,
    reviewedBy: raw.reviewedBy?._id
      ? { id: String(raw.reviewedBy._id), fullName: raw.reviewedBy.fullName, role: raw.reviewedBy.role }
      : raw.reviewedBy
        ? String(raw.reviewedBy)
        : null,
    reviewedAt: raw.reviewedAt,
    languagePreferences: raw.languagePreferences,
    voicePreferences: raw.voicePreferences,
    counts: {
      documents: raw.documents?.length || 0,
      recordings: raw.recordings?.length || 0,
      notes: raw.notes?.length || 0,
      narrations: raw.narrations?.length || 0,
    },
    createdBy: raw.createdBy?._id
      ? { id: String(raw.createdBy._id), fullName: raw.createdBy.fullName, role: raw.createdBy.role }
      : String(raw.createdBy || ''),
    createdAt: raw.createdAt,
    updatedAt: raw.updatedAt,
  };

  if (summaryOnly) return serialized;

  serialized.liveDraftTranscript = raw.liveDraftTranscript || '';
  serialized.liveEditedTranscript = raw.liveEditedTranscript || '';
  serialized.documents = (raw.documents || []).map((d) => ({
    id: String(d._id),
    originalFileName: d.originalFileName,
    mimeType: d.mimeType,
    sizeBytes: d.sizeBytes,
    extractionStatus: d.extractionStatus,
    errorMessage: d.errorMessage || '',
    extractedText: d.extractedText || null,
    summary: d.summary || null,
    translations: (d.translations || []).map((t) => ({
      id: String(t._id),
      languageCode: t.languageCode,
      languageLabel: t.languageLabel,
      translatedText: t.translatedText,
      segments: t.segments || [],
      generatedAt: t.generatedAt,
    })),
    createdAt: d.createdAt,
  }));

  serialized.recordings = (raw.recordings || []).map((r) => ({
    id: String(r._id),
    title: r.title,
    originalFileName: r.originalFileName,
    mimeType: r.mimeType,
    sizeBytes: r.sizeBytes,
    durationSeconds: r.durationSeconds,
    inputLanguage: r.inputLanguage,
    detectedLanguage: r.detectedLanguage,
    originalTranscript: r.originalTranscript || '',
    editedTranscript: r.editedTranscript || '',
    transcriptSegments: r.transcriptSegments || [],
    createdAt: r.createdAt,
  }));

  serialized.notes = (raw.notes || []).map((n) => ({
    id: String(n._id),
    category: n.category,
    content: n.content,
    sourceType: n.sourceType,
    isAiDraft: Boolean(n.isAiDraft),
    isApproved: Boolean(n.isApproved),
    approvedAt: n.approvedAt,
    documentId: n.documentId ? String(n.documentId) : null,
    documentName: n.documentName || '',
    pageNumber: n.pageNumber ?? null,
    sectionRef: n.sectionRef || '',
    recordingId: n.recordingId ? String(n.recordingId) : null,
    timestampSeconds: n.timestampSeconds ?? null,
    createdAt: n.createdAt,
    updatedAt: n.updatedAt,
  }));

  serialized.narrations = (raw.narrations || []).map((t) => ({
    id: String(t._id),
    cacheKey: t.cacheKey,
    mode: t.mode,
    sourceId: t.sourceId,
    sourceLabel: t.sourceLabel,
    languageCode: t.languageCode,
    voiceName: t.voiceName,
    style: t.style,
    speakingSpeed: t.speakingSpeed,
    totalSegments: t.totalSegments,
    plannedSegments: (t.plannedSegments || []).map((p) => ({
      index: p.index,
      title: p.title,
      pageNumber: p.pageNumber ?? null,
      text: p.text,
    })),
    segments: (t.segments || []).map((s) => ({
      id: String(s._id),
      index: s.index,
      title: s.title,
      pageNumber: s.pageNumber ?? null,
      text: s.text,
      mimeType: s.mimeType,
      sizeBytes: s.sizeBytes,
      durationSeconds: s.durationSeconds,
    })),
    createdAt: t.createdAt,
  }));

  return serialized;
}

async function findAuthorizedSession(sessionId, user, { populate = false } = {}) {
  if (!mongoose.Types.ObjectId.isValid(sessionId)) {
    throw new BadRequestError('Invalid voice session ID.');
  }
  let query = VoiceSession.findOne({ _id: sessionId, deletedAt: null });
  if (populate) {
    query = query
      .populate('linkedPropertyId', 'propertyCode propertyType village mandal district')
      .populate('linkedProposalId', 'proposalNumber applicantName bankName')
      .populate('createdBy', 'fullName role')
      .populate('reviewedBy', 'fullName role');
  }
  const session = await query;
  if (!session) throw new NotFoundError('Voice legal session not found.');
  assertRecordAccess(user, session);
  return session;
}

export async function listVoiceSessions({ page = 1, limit = 20, search = '', status = '', linkedPropertyId = '', linkedProposalId = '' }, user) {
  const scope = buildRecordScopeFilter(user);
  const filter = { ...scope, deletedAt: null };

  if (status) filter.status = status;
  if (linkedPropertyId && mongoose.Types.ObjectId.isValid(linkedPropertyId)) {
    filter.linkedPropertyId = linkedPropertyId;
  }
  if (linkedProposalId && mongoose.Types.ObjectId.isValid(linkedProposalId)) {
    filter.linkedProposalId = linkedProposalId;
  }
  if (search?.trim()) {
    const escaped = search.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    filter.$or = [
      { title: new RegExp(escaped, 'i') },
      { sessionCode: new RegExp(escaped, 'i') },
    ];
  }

  const skip = (page - 1) * limit;
  const [items, total] = await Promise.all([
    VoiceSession.find(filter)
      .sort({ updatedAt: -1 })
      .skip(skip)
      .limit(limit)
      .populate('linkedPropertyId', 'propertyCode propertyType village mandal district')
      .populate('linkedProposalId', 'proposalNumber applicantName bankName')
      .populate('createdBy', 'fullName role')
      .lean(),
    VoiceSession.countDocuments(filter),
  ]);

  return {
    items: items.map((item) => serializeVoiceSession(item, { summaryOnly: true })),
    total,
    page,
    limit,
  };
}

export async function createVoiceSession(payload, user, req) {
  await resolveLinkedRecords({
    linkedPropertyId: payload.linkedPropertyId,
    linkedProposalId: payload.linkedProposalId,
  });

  const session = await VoiceSession.create({
    sessionCode: generateSessionCode(),
    title: payload.title?.trim() || 'Untitled Legal Session',
    linkedPropertyId: payload.linkedPropertyId || null,
    linkedProposalId: payload.linkedProposalId || null,
    status: 'DRAFT',
    languagePreferences: payload.languagePreferences || undefined,
    voicePreferences: payload.voicePreferences || undefined,
    createdBy: user.id,
    updatedBy: user.id,
  });

  await recordAuditEvent({
    actor: user,
    action: AUDIT_ACTIONS.CREATE,
    resourceType: 'VoiceSession',
    resourceId: session._id,
    resourceNumber: session.sessionCode,
    description: `Created legal voice session "${session.title}"`,
    req,
  });

  const populated = await findAuthorizedSession(session._id, user, { populate: true });
  return serializeVoiceSession(populated);
}

export async function getVoiceSessionById(sessionId, user) {
  const session = await findAuthorizedSession(sessionId, user, { populate: true });
  return serializeVoiceSession(session);
}

export async function updateVoiceSession(sessionId, payload, user, req) {
  const session = await findAuthorizedSession(sessionId, user);

  if (payload.linkedPropertyId !== undefined || payload.linkedProposalId !== undefined) {
    await resolveLinkedRecords({
      linkedPropertyId: payload.linkedPropertyId ?? session.linkedPropertyId,
      linkedProposalId: payload.linkedProposalId ?? session.linkedProposalId,
    });
  }

  if (payload.title !== undefined) session.title = payload.title.trim() || session.title;
  if (payload.linkedPropertyId !== undefined) session.linkedPropertyId = payload.linkedPropertyId || null;
  if (payload.linkedProposalId !== undefined) session.linkedProposalId = payload.linkedProposalId || null;
  if (payload.consentConfirmedAt !== undefined) {
    session.consentConfirmedAt = payload.consentConfirmedAt ? new Date(payload.consentConfirmedAt) : new Date();
  }
  if (payload.languagePreferences) {
    session.languagePreferences = {
      ...session.languagePreferences?.toObject?.(),
      ...payload.languagePreferences,
    };
  }
  if (payload.voicePreferences) {
    session.voicePreferences = {
      ...session.voicePreferences?.toObject?.(),
      ...payload.voicePreferences,
    };
  }
  if (payload.liveDraftTranscript !== undefined) {
    session.liveDraftTranscript = payload.liveDraftTranscript;
    if (session.status === 'DRAFT' && payload.liveDraftTranscript.trim()) {
      session.status = 'IN_PROGRESS';
    }
  }
  if (payload.liveEditedTranscript !== undefined) {
    session.liveEditedTranscript = payload.liveEditedTranscript;
  }
  if (payload.status && ['DRAFT', 'IN_PROGRESS'].includes(payload.status)) {
    session.status = payload.status;
  }

  session.updatedBy = user.id;
  session.version += 1;
  await session.save();

  await recordAuditEvent({
    actor: user,
    action: AUDIT_ACTIONS.UPDATE,
    resourceType: 'VoiceSession',
    resourceId: session._id,
    resourceNumber: session.sessionCode,
    description: `Updated legal voice session ${session.sessionCode}`,
    req,
  });

  const populated = await findAuthorizedSession(session._id, user, { populate: true });
  return serializeVoiceSession(populated);
}

export async function markVoiceSessionReviewed(sessionId, status, user, req) {
  const session = await findAuthorizedSession(sessionId, user);
  const nextStatus = status === 'COMPLETED' ? 'COMPLETED' : 'REVIEWED';

  session.status = nextStatus;
  session.reviewedBy = user.id;
  session.reviewedAt = new Date();
  // Approve reviewed notes automatically only when finalizing to COMPLETED, preserving existing approvals
  if (nextStatus === 'COMPLETED') {
    for (const note of session.notes) {
      if (!note.isApproved) {
        note.isApproved = true;
        note.approvedBy = user.id;
        note.approvedAt = new Date();
      }
    }
  }
  session.updatedBy = user.id;
  session.version += 1;
  await session.save();

  await recordAuditEvent({
    actor: user,
    action: AUDIT_ACTIONS.UPDATE,
    resourceType: 'VoiceSession',
    resourceId: session._id,
    resourceNumber: session.sessionCode,
    description: `Marked voice session ${session.sessionCode} as ${nextStatus}`,
    req,
  });

  const populated = await findAuthorizedSession(session._id, user, { populate: true });
  return serializeVoiceSession(populated);
}

export async function deleteVoiceSession(sessionId, user, req) {
  const session = await findAuthorizedSession(sessionId, user);

  const deletionTasks = [];
  for (const doc of session.documents || []) {
    deletionTasks.push(deleteVoiceFile(doc));
  }
  for (const rec of session.recordings || []) {
    deletionTasks.push(deleteVoiceFile(rec));
  }
  for (const track of session.narrations || []) {
    for (const seg of track.segments || []) {
      deletionTasks.push(deleteVoiceFile(seg));
    }
  }
  await Promise.allSettled(deletionTasks);

  session.deletedAt = new Date();
  session.deletedBy = user.id;
  session.documents = [];
  session.recordings = [];
  session.narrations = [];
  await session.save();

  await recordAuditEvent({
    actor: user,
    action: AUDIT_ACTIONS.ARCHIVE,
    resourceType: 'VoiceSession',
    resourceId: session._id,
    resourceNumber: session.sessionCode,
    description: `Deleted voice session ${session.sessionCode} and purged associated files`,
    req,
  });

  return { deleted: true, id: String(session._id) };
}

export async function uploadSessionDocument({ sessionId, fileName, declaredMimeType, buffer, user, req }) {
  if (!Buffer.isBuffer(buffer) || buffer.length === 0) {
    throw new BadRequestError('Uploaded document file is empty.');
  }
  if (buffer.length > MAX_DOCUMENT_BYTES) {
    throw new PayloadTooLargeError('Document exceeds maximum allowed limit of 25 MB.');
  }

  const session = await findAuthorizedSession(sessionId, user);
  const safeName = sanitizeFileName(fileName, 'document');
  const detected = await fileTypeFromBuffer(buffer).catch(() => null);
  const mimeType = resolveDocMime(safeName, declaredMimeType, detected?.mime);

  if (!mimeType) {
    throw new ValidationError(
      'Unsupported document format. Supported formats: PDF, DOC, DOCX, TXT, JPG, JPEG, PNG, WebP, TIFF.'
    );
  }

  const storageKey = `voice/${session._id}/docs/${crypto.randomUUID()}-${safeName}`;
  const stored = await putVoiceFile({
    key: storageKey,
    buffer,
    mimeType,
    metadata: { sessionId: String(session._id), type: 'document' },
  });

  session.documents.push({
    originalFileName: safeName,
    storageKind: stored.storageKind,
    storageKey: stored.storageKey,
    gridFsId: stored.gridFsId,
    mimeType,
    detectedMimeType: detected?.mime || mimeType,
    sizeBytes: stored.sizeBytes,
    sha256: stored.sha256,
    extractionStatus: 'PENDING',
    uploadedBy: user.id,
  });

  if (session.status === 'DRAFT') session.status = 'IN_PROGRESS';
  session.updatedBy = user.id;
  session.version += 1;
  await session.save();

  const createdDoc = session.documents[session.documents.length - 1];

  await recordAuditEvent({
    actor: user,
    action: AUDIT_ACTIONS.UPLOAD_FILE,
    resourceType: 'VoiceSession',
    resourceId: session._id,
    resourceNumber: session.sessionCode,
    description: `Uploaded document (${mimeType}, ${stored.sizeBytes} bytes) to voice session ${session.sessionCode}`,
    req,
  });

  return serializeVoiceSession(session).documents.find((d) => d.id === String(createdDoc._id));
}

export async function extractSessionDocument({ sessionId, docId, user }) {
  const session = await findAuthorizedSession(sessionId, user);
  const doc = session.documents.id(docId);
  if (!doc) throw new NotFoundError('Document not found in this session.');

  doc.extractionStatus = 'PROCESSING';
  doc.errorMessage = '';
  await session.save();

  try {
    const buffer = await getVoiceFileBuffer(doc);
    const extracted = await extractDocumentWithGemini({
      buffer,
      declaredMimeType: doc.mimeType,
      originalFileName: doc.originalFileName,
    });

    // Re-fetch latest session document to avoid VersionError if concurrent updates/deletes occurred during Gemini extraction
    const latestSession = await VoiceSession.findOne({ _id: sessionId, deletedAt: null });
    if (!latestSession) throw new NotFoundError('Voice session was removed while extracting.');
    const latestDoc = latestSession.documents.id(docId);
    if (!latestDoc) throw new NotFoundError('Document was removed while extracting.');

    latestDoc.extractionStatus = 'READY';
    latestDoc.errorMessage = '';
    latestDoc.extractedText = {
      fullText: extracted.fullText,
      pageCount: extracted.pageCount,
      documentType: extracted.documentType,
      pages: extracted.pages,
      unreadableFlags: extracted.unreadableFlags,
      confidenceNote: extracted.confidenceNote,
      extractedAt: new Date(),
      modelUsed: extracted.modelUsed,
    };
    latestSession.updatedBy = user.id;
    latestSession.version += 1;
    await latestSession.save();

    return serializeVoiceSession(latestSession).documents.find((d) => d.id === String(latestDoc._id));
  } catch (err) {
    // Only mark FAILED if the session and document still exist and haven't been removed concurrently
    if (!(err instanceof NotFoundError)) {
      const latestSession = await VoiceSession.findOne({ _id: sessionId, deletedAt: null }).catch(() => null);
      const latestDoc = latestSession?.documents?.id(docId);
      if (latestSession && latestDoc) {
        latestDoc.extractionStatus = 'FAILED';
        latestDoc.errorMessage = err.message || 'Document text extraction failed.';
        await latestSession.save().catch(() => {});
      }
    }
    throw err;
  }
}

export async function summarizeSessionDocument({ sessionId, docId, force = false, user }) {
  const session = await findAuthorizedSession(sessionId, user);
  const doc = session.documents.id(docId);
  if (!doc) throw new NotFoundError('Document not found in this session.');

  if (!force && doc.summary?.overview) {
    return serializeVoiceSession(session).documents.find((d) => d.id === String(doc._id));
  }

  if (!doc.extractedText?.fullText && !(doc.extractedText?.pages?.length > 0)) {
    throw new ValidationError('Please extract the document content before summarizing.');
  }

  const summary = await summarizeDocumentWithGemini({
    fullText: doc.extractedText.fullText,
    pages: doc.extractedText.pages || [],
    originalFileName: doc.originalFileName,
  });

  doc.summary = {
    ...summary,
    isAiDraft: true,
    generatedAt: new Date(),
  };
  session.updatedBy = user.id;
  session.version += 1;
  await session.save();

  return serializeVoiceSession(session).documents.find((d) => d.id === String(doc._id));
}

export async function translateSessionDocument({
  sessionId,
  docId,
  targetLanguageCode,
  force = false,
  user,
}) {
  const session = await findAuthorizedSession(sessionId, user);
  const doc = session.documents.id(docId);
  if (!doc) throw new NotFoundError('Document not found in this session.');

  const existingIndex = (doc.translations || []).findIndex(
    (t) => t.languageCode === targetLanguageCode
  );
  if (!force && existingIndex >= 0 && doc.translations[existingIndex].translatedText) {
    return serializeVoiceSession(session).documents.find((d) => d.id === String(doc._id));
  }

  if (!doc.extractedText?.fullText && !(doc.extractedText?.pages?.length > 0)) {
    throw new ValidationError('Please extract the document content before translating.');
  }

  const result = await translateContentWithGemini({
    pages: doc.extractedText.pages || [],
    fullText: doc.extractedText.fullText || '',
    targetLanguageCode,
  });

  const entry = {
    languageCode: result.languageCode,
    languageLabel: result.languageLabel,
    translatedText: result.translatedText,
    segments: result.segments,
    generatedAt: new Date(),
    modelUsed: result.modelUsed,
  };

  if (existingIndex >= 0) {
    doc.translations[existingIndex] = { ...doc.translations[existingIndex].toObject(), ...entry };
  } else {
    doc.translations.push(entry);
  }

  session.updatedBy = user.id;
  session.version += 1;
  await session.save();

  return serializeVoiceSession(session).documents.find((d) => d.id === String(doc._id));
}

export async function deleteSessionDocument({ sessionId, docId, user, req }) {
  const session = await findAuthorizedSession(sessionId, user);
  const doc = session.documents.id(docId);
  if (!doc) throw new NotFoundError('Document not found in this session.');

  await deleteVoiceFile(doc);
  doc.deleteOne();
  session.updatedBy = user.id;
  session.version += 1;
  await session.save();

  await recordAuditEvent({
    actor: user,
    action: AUDIT_ACTIONS.ARCHIVE_FILE,
    resourceType: 'VoiceSession',
    resourceId: session._id,
    resourceNumber: session.sessionCode,
    description: `Removed uploaded document from voice session ${session.sessionCode}`,
    req,
  });

  return { deleted: true, docId };
}

export async function uploadSessionRecording({
  sessionId,
  title,
  fileName,
  declaredMimeType,
  durationSeconds = 0,
  inputLanguage = 'auto',
  detectedLanguage = '',
  originalTranscript = '',
  editedTranscript = '',
  buffer,
  user,
  req,
}) {
  if (!Buffer.isBuffer(buffer) || buffer.length === 0) {
    throw new BadRequestError('Audio recording payload is empty.');
  }
  if (buffer.length > MAX_RECORDING_BYTES) {
    throw new PayloadTooLargeError('Recording exceeds maximum upload size of 25 MB.');
  }

  const session = await findAuthorizedSession(sessionId, user);
  const safeName = sanitizeFileName(fileName, `recording-${Date.now()}.webm`);
  const detected = await fileTypeFromBuffer(buffer).catch(() => null);
  const mimeType = resolveAudioMime(safeName, declaredMimeType, detected?.mime);
  if (!mimeType) {
    throw new ValidationError('Unsupported audio format. Supported formats: WebM, OGG, WAV, MP3, MP4.');
  }

  const storageKey = `voice/${session._id}/recordings/${crypto.randomUUID()}-${safeName}`;
  const stored = await putVoiceFile({
    key: storageKey,
    buffer,
    mimeType,
    metadata: { sessionId: String(session._id), type: 'recording' },
  });

  session.recordings.push({
    title: String(title || '').trim() || `Legal Dictation #${session.recordings.length + 1}`,
    originalFileName: safeName,
    storageKind: stored.storageKind,
    storageKey: stored.storageKey,
    gridFsId: stored.gridFsId,
    mimeType,
    detectedMimeType: detected?.mime || mimeType,
    sizeBytes: stored.sizeBytes,
    sha256: stored.sha256,
    durationSeconds: Math.max(0, Number(durationSeconds) || 0),
    inputLanguage: inputLanguage || 'auto',
    detectedLanguage: detectedLanguage || '',
    originalTranscript: String(originalTranscript || ''),
    editedTranscript: String(editedTranscript || originalTranscript || ''),
    recordedBy: user.id,
  });

  if (session.status === 'DRAFT') session.status = 'IN_PROGRESS';
  session.updatedBy = user.id;
  session.version += 1;
  await session.save();

  const createdRec = session.recordings[session.recordings.length - 1];

  await recordAuditEvent({
    actor: user,
    action: AUDIT_ACTIONS.UPLOAD_FILE,
    resourceType: 'VoiceSession',
    resourceId: session._id,
    resourceNumber: session.sessionCode,
    description: `Saved original audio recording (${stored.sizeBytes} bytes) in voice session ${session.sessionCode}`,
    req,
  });

  return serializeVoiceSession(session).recordings.find((r) => r.id === String(createdRec._id));
}

export async function updateSessionRecording({ sessionId, recId, updates, user }) {
  const session = await findAuthorizedSession(sessionId, user);
  const rec = session.recordings.id(recId);
  if (!rec) throw new NotFoundError('Recording not found in this session.');

  if (updates.title !== undefined) rec.title = updates.title.trim() || rec.title;
  if (updates.editedTranscript !== undefined) rec.editedTranscript = updates.editedTranscript;
  if (updates.detectedLanguage !== undefined) rec.detectedLanguage = updates.detectedLanguage;
  if (Array.isArray(updates.transcriptSegments)) rec.transcriptSegments = updates.transcriptSegments;
  // Preserve originalTranscript once captured; allow appending/updating only if passed explicitly when empty
  if (updates.originalTranscript !== undefined && !rec.originalTranscript) {
    rec.originalTranscript = updates.originalTranscript;
  }

  session.updatedBy = user.id;
  session.version += 1;
  await session.save();

  return serializeVoiceSession(session).recordings.find((r) => r.id === String(rec._id));
}

export async function transcribeSessionRecording({ sessionId, recId, languageCode, user }) {
  const session = await findAuthorizedSession(sessionId, user);
  const rec = session.recordings.id(recId);
  if (!rec) throw new NotFoundError('Recording not found in this session.');

  const buffer = await getVoiceFileBuffer(rec);
  const label = getLanguageLabel(languageCode || rec.inputLanguage);
  const text = await transcribeAudioWithGemini({
    buffer,
    mimeType: rec.mimeType,
    languageLabel: label,
  });

  rec.originalTranscript = text;
  if (!rec.editedTranscript?.trim()) {
    rec.editedTranscript = text;
  }
  session.updatedBy = user.id;
  session.version += 1;
  await session.save();

  return serializeVoiceSession(session).recordings.find((r) => r.id === String(rec._id));
}

export async function generateSessionNotes({
  sessionId,
  incremental = false,
  replaceAiDrafts = true,
  transcriptOverride,
  user,
}) {
  const session = await findAuthorizedSession(sessionId, user);
  const preferredLang = getLanguageLabel(
    session.languagePreferences?.transcriptionLanguage || 'en-IN'
  );

  const combinedTranscriptParts = [];
  const transcriptSegments = [];

  for (const rec of session.recordings || []) {
    const text = rec.editedTranscript?.trim() || rec.originalTranscript?.trim();
    if (text) combinedTranscriptParts.push(`[${rec.title}]:\n${text}`);
    if (Array.isArray(rec.transcriptSegments)) {
      transcriptSegments.push(...rec.transcriptSegments);
    }
  }
  const activeTranscript =
    transcriptOverride?.trim() ||
    session.liveEditedTranscript?.trim() ||
    session.liveDraftTranscript?.trim();
  if (activeTranscript) {
    combinedTranscriptParts.push(activeTranscript);
  }

  const generated = await generateStructuredNotesWithGemini({
    transcriptSegments,
    transcriptText: combinedTranscriptParts.join('\n\n'),
    documents: session.documents || [],
    preferredLanguageLabel: preferredLang,
    incremental,
  });

  if (!incremental && replaceAiDrafts) {
    session.notes = session.notes.filter((n) => n.sourceType === 'MANUAL' || n.isApproved);
  }

  const existingKeys = new Set(
    session.notes.map((n) => `${n.category}::${String(n.content).trim().toLowerCase().slice(0, 72)}`)
  );

  for (const item of generated) {
    const key = `${item.category}::${String(item.content).trim().toLowerCase().slice(0, 72)}`;
    if (existingKeys.has(key)) continue;
    existingKeys.add(key);

    const matchedDoc = item.documentName
      ? session.documents.find((d) =>
          d.originalFileName.toLowerCase().includes(item.documentName.toLowerCase())
        )
      : null;

    session.notes.push({
      category: item.category,
      content: item.content.trim(),
      sourceType: item.sourceType === 'AI_DOCUMENT' ? 'AI_DOCUMENT' : 'AI_RECORDING',
      isAiDraft: true,
      isApproved: false,
      documentId: matchedDoc?._id || null,
      documentName: item.documentName || matchedDoc?.originalFileName || '',
      pageNumber: item.pageNumber ?? null,
      sectionRef: item.sectionRef || '',
      timestampSeconds: item.timestampSeconds ?? null,
      createdBy: user.id,
      updatedBy: user.id,
    });
  }

  session.updatedBy = user.id;
  session.version += 1;
  await session.save();

  return serializeVoiceSession(session).notes;
}

export async function addManualNote({ sessionId, payload, user }) {
  const session = await findAuthorizedSession(sessionId, user);
  if (!VOICE_NOTE_CATEGORIES.includes(payload.category)) {
    throw new ValidationError('Invalid legal note category.');
  }

  session.notes.push({
    category: payload.category,
    content: payload.content.trim(),
    sourceType: 'MANUAL',
    isAiDraft: false,
    isApproved: true,
    approvedBy: user.id,
    approvedAt: new Date(),
    documentId: payload.documentId || null,
    documentName: payload.documentName || '',
    pageNumber: payload.pageNumber ?? null,
    sectionRef: payload.sectionRef || '',
    timestampSeconds: payload.timestampSeconds ?? null,
    createdBy: user.id,
    updatedBy: user.id,
  });

  if (session.status === 'DRAFT') session.status = 'IN_PROGRESS';
  session.updatedBy = user.id;
  session.version += 1;
  await session.save();

  return serializeVoiceSession(session).notes;
}

export async function updateSessionNote({ sessionId, noteId, payload, user }) {
  const session = await findAuthorizedSession(sessionId, user);
  const note = session.notes.id(noteId);
  if (!note) throw new NotFoundError('Note not found in this session.');

  if (payload.category && VOICE_NOTE_CATEGORIES.includes(payload.category)) {
    note.category = payload.category;
  }
  if (payload.content !== undefined) {
    note.content = payload.content.trim();
  }
  if (payload.isApproved !== undefined) {
    note.isApproved = Boolean(payload.isApproved);
    if (note.isApproved) {
      note.approvedBy = user.id;
      note.approvedAt = new Date();
    } else {
      note.approvedBy = null;
      note.approvedAt = null;
    }
  }
  note.updatedBy = user.id;
  session.updatedBy = user.id;
  session.version += 1;
  await session.save();

  return serializeVoiceSession(session).notes;
}

export async function deleteSessionNote({ sessionId, noteId, user }) {
  const session = await findAuthorizedSession(sessionId, user);
  const note = session.notes.id(noteId);
  if (!note) throw new NotFoundError('Note not found in this session.');

  note.deleteOne();
  session.updatedBy = user.id;
  session.version += 1;
  await session.save();

  return serializeVoiceSession(session).notes;
}

async function resolveNarrationSource(session, { mode, sourceId, languageCode }) {
  if (mode === 'NOTES') {
    if (!session.notes?.length) {
      throw new ValidationError('No notes available in this session to narrate.');
    }
    const groupedText = VOICE_NOTE_CATEGORIES.map((cat) => {
      const items = session.notes.filter((n) => n.category === cat);
      if (!items.length) return '';
      return `${cat}.\n${items.map((n, i) => `${i + 1}. ${n.content}`).join('\n')}`;
    })
      .filter(Boolean)
      .join('\n\n');

    const chunks = splitTextIntoChunks(groupedText, 1000);
    return {
      sourceLabel: 'Structured Legal Notes',
      plannedSegments: chunks.map((text, index) => ({
        index,
        title: `Notes Part ${index + 1}`,
        pageNumber: null,
        text,
      })),
    };
  }

  const doc = session.documents.id(sourceId);
  if (!doc) throw new NotFoundError('Source document not found for narration.');

  if (mode === 'DOCUMENT_SUMMARY') {
    if (!doc.summary?.overview) {
      const sum = await summarizeDocumentWithGemini({
        fullText: doc.extractedText?.fullText || '',
        pages: doc.extractedText?.pages || [],
        originalFileName: doc.originalFileName,
      });
      doc.summary = { ...sum, isAiDraft: true, generatedAt: new Date() };
    }
    const parts = [
      `Summary of ${doc.originalFileName}.`,
      doc.summary.overview,
      doc.summary.importantClauses?.length
        ? `Important clauses: ${doc.summary.importantClauses.join('; ')}.`
        : '',
      doc.summary.observations?.length
        ? `Observations: ${doc.summary.observations.join('; ')}.`
        : '',
    ].filter(Boolean);
    const chunks = splitTextIntoChunks(parts.join('\n\n'), 1000);
    return {
      sourceLabel: `${doc.originalFileName} (Summary)`,
      plannedSegments: chunks.map((text, index) => ({
        index,
        title: `Summary Part ${index + 1}`,
        pageNumber: null,
        text,
      })),
    };
  }

  if (mode === 'DOCUMENT_TRANSLATED') {
    let translation = (doc.translations || []).find((t) => t.languageCode === languageCode);
    if (!translation) {
      const tr = await translateContentWithGemini({
        pages: doc.extractedText?.pages || [],
        fullText: doc.extractedText?.fullText || '',
        targetLanguageCode: languageCode,
      });
      doc.translations.push({ ...tr, generatedAt: new Date() });
      translation = doc.translations[doc.translations.length - 1];
    }

    const planned = [];
    let segIdx = 0;
    const rawSegs =
      translation.segments?.length > 0
        ? translation.segments
        : [{ pageNumber: 1, sectionTitle: 'Translated Document', translatedText: translation.translatedText }];

    for (const s of rawSegs) {
      const chunks = splitTextIntoChunks(s.translatedText || '', 950);
      for (const c of chunks) {
        planned.push({
          index: segIdx++,
          title: `${s.sectionTitle || `Page ${s.pageNumber || 1}`}`,
          pageNumber: s.pageNumber ?? 1,
          text: c,
        });
      }
    }
    if (!planned.length) throw new ValidationError('Translated content is empty.');
    return {
      sourceLabel: `${doc.originalFileName} (${translation.languageLabel || languageCode})`,
      plannedSegments: planned,
    };
  }

  // DOCUMENT_FULL
  const pages = doc.extractedText?.pages || [];
  const planned = [];
  let idx = 0;
  if (pages.length > 0) {
    for (const page of pages) {
      const chunks = splitTextIntoChunks(page.text || '', 1000);
      for (let part = 0; part < chunks.length; part++) {
        planned.push({
          index: idx++,
          title:
            chunks.length > 1
              ? `Page ${page.pageNumber} (${part + 1}/${chunks.length})`
              : `Page ${page.pageNumber}${page.sectionTitle ? ` — ${page.sectionTitle}` : ''}`,
          pageNumber: page.pageNumber,
          text: chunks[part],
        });
      }
    }
  } else if (doc.extractedText?.fullText) {
    for (const chunk of splitTextIntoChunks(doc.extractedText.fullText, 1000)) {
      planned.push({
        index: idx++,
        title: `Section ${idx}`,
        pageNumber: 1,
        text: chunk,
      });
    }
  }

  if (!planned.length) {
    throw new ValidationError('Extract the document text before generating full narration.');
  }

  return {
    sourceLabel: `${doc.originalFileName} (Full Reading)`,
    plannedSegments: planned,
  };
}

async function synthesizeAndStoreSegment({ session, track, plannedSeg, voiceConfig }) {
  const existing = track.segments.find((s) => s.index === plannedSeg.index);
  if (existing) return existing;

  const synth = await synthesizeSpeechSegmentWithGemini({
    text: plannedSeg.text,
    languageCode: track.languageCode,
    voiceName: track.voiceName,
    style: track.style,
    speakingSpeed: track.speakingSpeed,
    tone: voiceConfig.tone || 'Clear Legal',
  });

  const ext = synth.mimeType === 'audio/mpeg' ? 'mp3' : 'wav';
  const storageKey = `voice/${session._id}/narrations/${track._id}-seg-${plannedSeg.index}.${ext}`;
  const stored = await putVoiceFile({
    key: storageKey,
    buffer: synth.buffer,
    mimeType: synth.mimeType,
    metadata: {
      sessionId: String(session._id),
      trackId: String(track._id),
      segmentIndex: plannedSeg.index,
      type: 'narration',
    },
  });

  track.segments.push({
    index: plannedSeg.index,
    title: plannedSeg.title,
    pageNumber: plannedSeg.pageNumber,
    text: plannedSeg.text,
    storageKind: stored.storageKind,
    storageKey: stored.storageKey,
    gridFsId: stored.gridFsId,
    mimeType: stored.mimeType,
    sizeBytes: stored.sizeBytes,
    durationSeconds: synth.durationSeconds,
  });
  track.segments.sort((a, b) => a.index - b.index);
  return track.segments.find((s) => s.index === plannedSeg.index);
}

export async function narrateSessionContent({
  sessionId,
  mode,
  sourceId,
  languageCode,
  voiceName,
  style,
  speakingSpeed,
  tone,
  initialSegments = 2,
  force = false,
  user,
}) {
  const session = await findAuthorizedSession(sessionId, user);
  const resolvedLang = languageCode || session.languagePreferences?.narrationLanguage || 'en-IN';
  const resolvedVoice = voiceName || session.voicePreferences?.voiceName || 'Kore';
  const resolvedStyle = style || session.voicePreferences?.style || 'PROFESSIONAL';
  const resolvedSpeed = Number(speakingSpeed || session.voicePreferences?.speakingSpeed || 1.0);
  const resolvedTone = tone || session.voicePreferences?.tone || 'Clear Legal';
  const resolvedSourceId = mode === 'NOTES' ? 'NOTES' : String(sourceId);

  const cacheKey = `${mode}:${resolvedSourceId}:${resolvedLang}:${resolvedVoice}:${resolvedStyle}:${resolvedSpeed}`;
  let track = session.narrations.find((t) => t.cacheKey === cacheKey);

  if (force && track) {
    for (const seg of track.segments || []) {
      await deleteVoiceFile(seg).catch(() => {});
    }
    track.deleteOne();
    track = null;
  }

  if (!track) {
    const resolved = await resolveNarrationSource(session, {
      mode,
      sourceId: resolvedSourceId,
      languageCode: resolvedLang,
    });

    session.narrations.push({
      cacheKey,
      mode,
      sourceId: resolvedSourceId,
      sourceLabel: resolved.sourceLabel,
      languageCode: resolvedLang,
      voiceName: resolvedVoice,
      style: resolvedStyle,
      speakingSpeed: resolvedSpeed,
      totalSegments: resolved.plannedSegments.length,
      plannedSegments: resolved.plannedSegments,
      segments: [],
      createdBy: user.id,
    });
    await session.save();
    track = session.narrations[session.narrations.length - 1];
  }

  const batchLimit = Math.min(track.plannedSegments.length, Math.max(1, initialSegments));
  for (let i = 0; i < batchLimit; i++) {
    const planned = track.plannedSegments[i];
    if (planned && !track.segments.some((s) => s.index === planned.index)) {
      await synthesizeAndStoreSegment({
        session,
        track,
        plannedSeg: planned,
        voiceConfig: { tone: resolvedTone },
      });
    }
  }

  session.updatedBy = user.id;
  session.version += 1;
  await session.save();

  return serializeVoiceSession(session).narrations.find((t) => t.id === String(track._id));
}

export async function synthesizeNextNarrationSegment({
  sessionId,
  trackId,
  segmentIndex,
  user,
}) {
  const session = await findAuthorizedSession(sessionId, user);
  const track = session.narrations.id(trackId);
  if (!track) throw new NotFoundError('Narration track not found.');

  const idx = Number(segmentIndex);
  const planned = track.plannedSegments.find((p) => p.index === idx);
  if (!planned) throw new NotFoundError('Requested narration segment index does not exist.');

  await synthesizeAndStoreSegment({
    session,
    track,
    plannedSeg: planned,
    voiceConfig: session.voicePreferences || {},
  });

  await session.save();
  return serializeVoiceSession(session).narrations.find((t) => t.id === String(track._id));
}

export async function streamSessionBinary({ sessionId, kind, itemId, segId, req, res, user }) {
  const session = await findAuthorizedSession(sessionId, user);
  let fileDesc = null;
  let downloadName = 'media';

  if (kind === 'document') {
    const doc = session.documents.id(itemId);
    if (!doc) throw new NotFoundError('Document not found.');
    fileDesc = doc;
    downloadName = doc.originalFileName;
  } else if (kind === 'recording') {
    const rec = session.recordings.id(itemId);
    if (!rec) throw new NotFoundError('Recording not found.');
    fileDesc = rec;
    downloadName = rec.originalFileName;
  } else if (kind === 'narration') {
    const track = session.narrations.id(itemId);
    if (!track) throw new NotFoundError('Narration track not found.');
    const seg = track.segments.id(segId);
    if (!seg) throw new NotFoundError('Narration segment audio not found.');
    fileDesc = seg;
    downloadName = `${track.sourceLabel}-part-${seg.index + 1}.wav`;
  } else {
    throw new BadRequestError('Invalid media type.');
  }

  const totalSize = fileDesc.sizeBytes || 0;
  const rangeHeader = req.headers.range;
  const disposition = req.query.download === '1' ? 'attachment' : 'inline';
  const safeDispositionName = sanitizeFileName(downloadName);

  res.setHeader('Accept-Ranges', 'bytes');
  res.setHeader('Content-Type', fileDesc.mimeType || 'application/octet-stream');
  res.setHeader('Content-Disposition', `${disposition}; filename="${safeDispositionName}"`);
  res.setHeader('Cache-Control', 'private, max-age=300');

  let range = null;
  if (rangeHeader && totalSize > 0) {
    const match = /^bytes=(\d*)-(\d*)$/.exec(rangeHeader);
    if (match) {
      const start = match[1] ? Number(match[1]) : 0;
      const end = match[2] ? Math.min(totalSize - 1, Number(match[2])) : totalSize - 1;
      if (start <= end && start < totalSize) {
        range = { start, end };
        res.status(206);
        res.setHeader('Content-Range', `bytes ${start}-${end}/${totalSize}`);
        res.setHeader('Content-Length', end - start + 1);
      }
    }
  } else if (totalSize > 0) {
    res.setHeader('Content-Length', totalSize);
  }

  const stream = openVoiceFileStream(fileDesc, range);
  if (stream) {
    stream.on('error', (err) => {
      if (!res.headersSent) res.status(404).end();
      else res.end();
    });
    stream.pipe(res);
    return;
  }

  const buf = await getVoiceFileBuffer(fileDesc);
  if (range) {
    res.send(buf.subarray(range.start, range.end + 1));
  } else {
    res.send(buf);
  }
}

export async function exportSessionNotesPdf({ sessionId, user, req }) {
  const session = await findAuthorizedSession(sessionId, user, { populate: true });
  const data = serializeVoiceSession(session);

  const groupedNotesHtml = VOICE_NOTE_CATEGORIES.map((category) => {
    const notes = data.notes.filter((n) => n.category === category);
    if (!notes.length) return '';
    return `
      <div class="section">
        <div class="section-title">${escapeHtml(category)}</div>
        <ul>
          ${notes
            .map((n) => {
              const badge =
                n.sourceType === 'MANUAL'
                  ? 'Manual Entry'
                  : n.isApproved
                    ? 'AI Approved'
                    : 'AI Draft (Pending Review)';
              const refParts = [];
              if (n.documentName) refParts.push(n.documentName);
              if (n.pageNumber) refParts.push(`Page ${n.pageNumber}`);
              if (n.timestampSeconds != null) refParts.push(`Audio ${n.timestampSeconds}s`);
              const refLine = refParts.length ? ` · Ref: ${refParts.join(', ')}` : '';
              return `<li><strong>${escapeHtml(badge)}${escapeHtml(refLine)}:</strong> ${escapeHtml(
                n.content
              )}</li>`;
            })
            .join('')}
        </ul>
      </div>`;
  })
    .filter(Boolean)
    .join('');

  const transcriptsHtml = data.recordings
    .map(
      (r) => `
      <div class="transcript-box">
        <div class="sub-label">${escapeHtml(r.title)} (${Math.round(r.durationSeconds || 0)}s)</div>
        <p>${escapeHtml(r.editedTranscript || r.originalTranscript || 'No transcription captured.')}</p>
      </div>`
    )
    .join('');

  const html = `<!DOCTYPE html>
  <html lang="en">
  <head>
    <meta charset="utf-8" />
    <style>
      body { font-family: Arial, Helvetica, sans-serif; color: #181818; font-size: 11px; line-height: 1.5; margin: 0; }
      .header { border-bottom: 1.5px solid #181818; padding-bottom: 8px; margin-bottom: 12px; display: flex; justify-content: space-between; align-items: flex-end; }
      .firm { font-size: 15px; font-weight: 700; letter-spacing: 0.02em; }
      .doc-title { font-size: 13px; margin-top: 2px; }
      .meta { font-size: 10px; color: #555; text-align: right; }
      .grid { display: flex; gap: 16px; padding: 8px 10px; background: #F7F7F8; border: 1px solid #E2E2E5; margin-bottom: 14px; }
      .grid-col { flex: 1; font-size: 10.5px; }
      .section { margin-bottom: 12px; page-break-inside: avoid; }
      .section-title { font-size: 11.5px; font-weight: 700; border-bottom: 1px solid #D4D4D8; padding-bottom: 3px; margin-bottom: 6px; text-transform: uppercase; letter-spacing: 0.03em; }
      ul { margin: 4px 0 0 18px; padding: 0; }
      li { margin-bottom: 5px; }
      .transcript-box { border: 1px solid #E2E2E5; padding: 8px 10px; margin-bottom: 8px; background: #FAFAFA; }
      .sub-label { font-weight: 700; font-size: 10.5px; margin-bottom: 4px; color: #333; }
      .notice { margin-top: 16px; padding-top: 8px; border-top: 1px solid #D4D4D8; font-size: 9.5px; color: #555; }
    </style>
  </head>
  <body>
    <div class="header">
      <div>
        <div class="firm">RPRG LAW FIRM — LEGAL DOCUMENTATION WORKSPACE</div>
        <div class="doc-title">${escapeHtml(data.title)}</div>
      </div>
      <div class="meta">
        <div>Session Code: <strong>${escapeHtml(data.sessionCode)}</strong></div>
        <div>Status: ${escapeHtml(data.status)}</div>
      </div>
    </div>

    <div class="grid">
      <div class="grid-col">
        <div><strong>Linked Property:</strong> ${escapeHtml(
          data.linkedProperty ? `${data.linkedProperty.propertyCode} (${data.linkedProperty.location || ''})` : 'Independent Session'
        )}</div>
        <div><strong>Linked Loan Proposal:</strong> ${escapeHtml(
          data.linkedProposal ? `${data.linkedProposal.proposalNumber} — ${data.linkedProposal.applicantName}` : 'None'
        )}</div>
      </div>
      <div class="grid-col">
        <div><strong>Prepared By:</strong> ${escapeHtml(data.createdBy?.fullName || 'Authorized User')}</div>
        <div><strong>Reviewed Status:</strong> ${escapeHtml(
          data.reviewedAt ? `Reviewed on ${new Date(data.reviewedAt).toLocaleString('en-IN')}` : 'Pending Final Review'
        )}</div>
      </div>
    </div>

    ${groupedNotesHtml || '<p>No structured legal notes recorded in this session.</p>'}

    ${
      transcriptsHtml || data.liveEditedTranscript || data.liveDraftTranscript
        ? `<div class="section">
             <div class="section-title">Recorded Opinion Transcript</div>
             ${transcriptsHtml}
             ${
               data.liveEditedTranscript || data.liveDraftTranscript
                 ? `<div class="transcript-box"><div class="sub-label">Session Draft Transcript</div><p>${escapeHtml(
                     data.liveEditedTranscript || data.liveDraftTranscript
                   )}</p></div>`
                 : ''
             }
           </div>`
        : ''
    }

    <div class="notice">
      Confidential Legal Documentation · AI-assisted notes marked as Draft require authorized legal review before official opinion issuance.
    </div>
  </body>
  </html>`;

  const pdfBuffer = await renderCustomHtmlToPdf(html, {
    landscape: false,
    footerRightLabel: `RPRG Voice Documentation · ${data.sessionCode}`,
  });

  await recordAuditEvent({
    actor: user,
    action: AUDIT_ACTIONS.EXPORT,
    resourceType: 'VoiceSession',
    resourceId: session._id,
    resourceNumber: session.sessionCode,
    description: `Exported structured legal notes PDF for ${session.sessionCode}`,
    req,
  });

  return {
    buffer: pdfBuffer,
    fileName: `${data.sessionCode}-Legal-Notes.pdf`,
  };
}
