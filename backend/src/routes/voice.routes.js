import express, { Router } from 'express';
import { z } from 'zod';
import {
  addManualNote,
  createVoiceSession,
  deleteSessionDocument,
  deleteSessionNote,
  deleteVoiceSession,
  exportSessionNotesPdf,
  extractSessionDocument,
  generateSessionNotes,
  getVoiceSessionById,
  listVoiceSessions,
  markVoiceSessionReviewed,
  narrateSessionContent,
  streamSessionBinary,
  summarizeSessionDocument,
  synthesizeNextNarrationSegment,
  transcribeSessionRecording,
  translateSessionDocument,
  updateSessionNote,
  updateSessionRecording,
  updateVoiceSession,
  uploadSessionDocument,
  uploadSessionRecording,
} from '../services/voice.service.js';
import { getAvailableVoiceProfiles } from '../services/gemini.service.js';
import { createLiveWsTicket } from '../services/voiceLive.service.js';
import { authenticate } from '../middleware/auth.middleware.js';
import { requireAnyPermission } from '../middleware/authorize.middleware.js';
import { validateRequest } from '../middleware/validate.middleware.js';
import { aiRateLimiter } from '../middleware/rateLimit.middleware.js';
import {
  PERMISSIONS,
  VOICE_NOTE_CATEGORIES,
  VOICE_SUPPORTED_LANGUAGES,
} from '../constants/index.js';
import { objectIdSchema } from '../validators/schemas.js';
import { sendPaginated, sendSuccess } from '../utils/response.js';
import { BadRequestError } from '../utils/errors.js';

const router = Router();
router.use(authenticate);

const READ_PERMS = [PERMISSIONS.PROPOSALS_READ, PERMISSIONS.PROPERTIES_READ];
const WRITE_PERMS = [
  PERMISSIONS.PROPOSALS_CREATE,
  PERMISSIONS.PROPERTIES_CREATE,
  PERMISSIONS.PROPOSALS_UPDATE,
  PERMISSIONS.PROPERTIES_UPDATE,
];

const validLangCodes = new Set(['auto', ...VOICE_SUPPORTED_LANGUAGES.map((l) => l.code)]);

const languagePrefSchema = z
  .object({
    recordingLanguage: z.string().refine((v) => validLangCodes.has(v), 'Unsupported language').optional(),
    transcriptionLanguage: z.string().optional(),
    narrationLanguage: z.string().optional(),
  })
  .optional();

const voicePrefSchema = z
  .object({
    voiceName: z.string().trim().min(1).max(64).optional(),
    gender: z.enum(['FEMALE', 'MALE', 'NEUTRAL']).optional(),
    style: z.enum(['PROFESSIONAL', 'NEUTRAL', 'CONVERSATIONAL']).optional(),
    speakingSpeed: z.number().min(0.75).max(1.5).optional(),
    tone: z.string().trim().max(80).optional(),
  })
  .optional();

function decodeHeaderValue(val, fallback = '') {
  if (!val) return fallback;
  try {
    return decodeURIComponent(String(val));
  } catch {
    return String(val);
  }
}

router.get('/voices', requireAnyPermission(READ_PERMS), async (req, res, next) => {
  try {
    const voices = await getAvailableVoiceProfiles();
    sendSuccess(res, {
      voices,
      languages: VOICE_SUPPORTED_LANGUAGES,
      noteCategories: VOICE_NOTE_CATEGORIES,
    });
  } catch (err) {
    next(err);
  }
});

router.post(
  '/live-ticket',
  requireAnyPermission(WRITE_PERMS),
  aiRateLimiter,
  validateRequest({
    body: z.object({
      voiceSessionId: objectIdSchema.optional().nullable(),
    }),
  }),
  async (req, res, next) => {
    try {
      const ticket = createLiveWsTicket({
        userId: req.user.id,
        sessionId: req.user.sessionId,
        voiceSessionId: req.body.voiceSessionId || null,
      });
      sendSuccess(res, { ticket });
    } catch (err) {
      next(err);
    }
  }
);

router.get('/sessions', requireAnyPermission(READ_PERMS), async (req, res, next) => {
  try {
    const page = Math.max(1, Number(req.query.page) || 1);
    const limit = Math.min(50, Math.max(1, Number(req.query.limit) || 20));
    const result = await listVoiceSessions(
      {
        page,
        limit,
        search: req.query.search || '',
        status: req.query.status || '',
        linkedPropertyId: req.query.linkedPropertyId || '',
        linkedProposalId: req.query.linkedProposalId || '',
      },
      req.user
    );
    sendPaginated(res, result.items, { page: result.page, limit: result.limit, total: result.total });
  } catch (err) {
    next(err);
  }
});

router.post(
  '/sessions',
  requireAnyPermission(WRITE_PERMS),
  validateRequest({
    body: z.object({
      title: z.string().trim().min(1).max(200).optional(),
      linkedPropertyId: objectIdSchema.optional().nullable(),
      linkedProposalId: objectIdSchema.optional().nullable(),
      languagePreferences: languagePrefSchema,
      voicePreferences: voicePrefSchema,
    }),
  }),
  async (req, res, next) => {
    try {
      const session = await createVoiceSession(req.body, req.user, req);
      sendSuccess(res, session, 201);
    } catch (err) {
      next(err);
    }
  }
);

router.get(
  '/sessions/:id',
  requireAnyPermission(READ_PERMS),
  validateRequest({ params: z.object({ id: objectIdSchema }) }),
  async (req, res, next) => {
    try {
      const session = await getVoiceSessionById(req.params.id, req.user);
      sendSuccess(res, session);
    } catch (err) {
      next(err);
    }
  }
);

router.patch(
  '/sessions/:id',
  requireAnyPermission(WRITE_PERMS),
  validateRequest({
    params: z.object({ id: objectIdSchema }),
    body: z.object({
      title: z.string().trim().min(1).max(200).optional(),
      linkedPropertyId: objectIdSchema.optional().nullable(),
      linkedProposalId: objectIdSchema.optional().nullable(),
      consentConfirmedAt: z.string().optional().nullable(),
      languagePreferences: languagePrefSchema,
      voicePreferences: voicePrefSchema,
      liveDraftTranscript: z.string().max(500000).optional(),
      liveEditedTranscript: z.string().max(500000).optional(),
      status: z.enum(['DRAFT', 'IN_PROGRESS']).optional(),
    }),
  }),
  async (req, res, next) => {
    try {
      const updated = await updateVoiceSession(req.params.id, req.body, req.user, req);
      sendSuccess(res, updated);
    } catch (err) {
      next(err);
    }
  }
);

router.post(
  '/sessions/:id/review',
  requireAnyPermission(WRITE_PERMS),
  validateRequest({
    params: z.object({ id: objectIdSchema }),
    body: z.object({
      status: z.enum(['REVIEWED', 'COMPLETED']).default('REVIEWED'),
    }),
  }),
  async (req, res, next) => {
    try {
      const updated = await markVoiceSessionReviewed(req.params.id, req.body.status, req.user, req);
      sendSuccess(res, updated);
    } catch (err) {
      next(err);
    }
  }
);

router.delete(
  '/sessions/:id',
  requireAnyPermission(WRITE_PERMS),
  validateRequest({ params: z.object({ id: objectIdSchema }) }),
  async (req, res, next) => {
    try {
      const result = await deleteVoiceSession(req.params.id, req.user, req);
      sendSuccess(res, result);
    } catch (err) {
      next(err);
    }
  }
);

// Documents
router.post(
  '/sessions/:id/documents/upload',
  requireAnyPermission(WRITE_PERMS),
  validateRequest({ params: z.object({ id: objectIdSchema }) }),
  express.raw({ type: 'application/octet-stream', limit: '26mb' }),
  async (req, res, next) => {
    try {
      if (!Buffer.isBuffer(req.body) || req.body.length === 0) {
        throw new BadRequestError('Binary document payload is required.');
      }
      const fileName = decodeHeaderValue(
        req.headers['x-file-name'] || req.query.fileName,
        'legal-document'
      );
      const declaredMimeType = decodeHeaderValue(
        req.headers['x-mime-type'] || req.query.mimeType,
        ''
      );
      const doc = await uploadSessionDocument({
        sessionId: req.params.id,
        fileName,
        declaredMimeType,
        buffer: req.body,
        user: req.user,
        req,
      });
      sendSuccess(res, doc, 201);
    } catch (err) {
      next(err);
    }
  }
);

router.post(
  '/sessions/:id/documents/:docId/extract',
  requireAnyPermission(WRITE_PERMS),
  aiRateLimiter,
  validateRequest({ params: z.object({ id: objectIdSchema, docId: objectIdSchema }) }),
  async (req, res, next) => {
    try {
      const doc = await extractSessionDocument({
        sessionId: req.params.id,
        docId: req.params.docId,
        user: req.user,
      });
      sendSuccess(res, doc);
    } catch (err) {
      next(err);
    }
  }
);

router.post(
  '/sessions/:id/documents/:docId/summarize',
  requireAnyPermission(WRITE_PERMS),
  aiRateLimiter,
  validateRequest({
    params: z.object({ id: objectIdSchema, docId: objectIdSchema }),
    body: z.object({ force: z.boolean().optional().default(false) }),
  }),
  async (req, res, next) => {
    try {
      const doc = await summarizeSessionDocument({
        sessionId: req.params.id,
        docId: req.params.docId,
        force: req.body.force,
        user: req.user,
      });
      sendSuccess(res, doc);
    } catch (err) {
      next(err);
    }
  }
);

router.post(
  '/sessions/:id/documents/:docId/translate',
  requireAnyPermission(WRITE_PERMS),
  aiRateLimiter,
  validateRequest({
    params: z.object({ id: objectIdSchema, docId: objectIdSchema }),
    body: z.object({
      targetLanguageCode: z.string().min(2).max(16),
      force: z.boolean().optional().default(false),
    }),
  }),
  async (req, res, next) => {
    try {
      const doc = await translateSessionDocument({
        sessionId: req.params.id,
        docId: req.params.docId,
        targetLanguageCode: req.body.targetLanguageCode,
        force: req.body.force,
        user: req.user,
      });
      sendSuccess(res, doc);
    } catch (err) {
      next(err);
    }
  }
);

router.get(
  '/sessions/:id/documents/:docId/file',
  requireAnyPermission(READ_PERMS),
  validateRequest({ params: z.object({ id: objectIdSchema, docId: objectIdSchema }) }),
  async (req, res, next) => {
    try {
      await streamSessionBinary({
        sessionId: req.params.id,
        kind: 'document',
        itemId: req.params.docId,
        req,
        res,
        user: req.user,
      });
    } catch (err) {
      next(err);
    }
  }
);

router.delete(
  '/sessions/:id/documents/:docId',
  requireAnyPermission(WRITE_PERMS),
  validateRequest({ params: z.object({ id: objectIdSchema, docId: objectIdSchema }) }),
  async (req, res, next) => {
    try {
      const result = await deleteSessionDocument({
        sessionId: req.params.id,
        docId: req.params.docId,
        user: req.user,
        req,
      });
      sendSuccess(res, result);
    } catch (err) {
      next(err);
    }
  }
);

// Recordings
router.post(
  '/sessions/:id/recordings/upload',
  requireAnyPermission(WRITE_PERMS),
  validateRequest({ params: z.object({ id: objectIdSchema }) }),
  express.raw({ type: 'application/octet-stream', limit: '26mb' }),
  async (req, res, next) => {
    try {
      if (!Buffer.isBuffer(req.body) || req.body.length === 0) {
        throw new BadRequestError('Binary audio payload is required.');
      }
      const recording = await uploadSessionRecording({
        sessionId: req.params.id,
        title: decodeHeaderValue(req.headers['x-recording-title'] || req.query.title, ''),
        fileName: decodeHeaderValue(
          req.headers['x-file-name'] || req.query.fileName,
          'recording.webm'
        ),
        declaredMimeType: decodeHeaderValue(
          req.headers['x-mime-type'] || req.query.mimeType,
          'audio/webm'
        ),
        durationSeconds: Number(req.headers['x-duration-seconds'] || req.query.durationSeconds || 0),
        inputLanguage: decodeHeaderValue(req.headers['x-input-language'] || req.query.inputLanguage, 'auto'),
        detectedLanguage: decodeHeaderValue(req.headers['x-detected-language'] || '', ''),
        buffer: req.body,
        user: req.user,
        req,
      });
      sendSuccess(res, recording, 201);
    } catch (err) {
      next(err);
    }
  }
);

router.patch(
  '/sessions/:id/recordings/:recId',
  requireAnyPermission(WRITE_PERMS),
  validateRequest({
    params: z.object({ id: objectIdSchema, recId: objectIdSchema }),
    body: z.object({
      title: z.string().trim().min(1).max(200).optional(),
      originalTranscript: z.string().max(500000).optional(),
      editedTranscript: z.string().max(500000).optional(),
      detectedLanguage: z.string().max(64).optional(),
      transcriptSegments: z
        .array(
          z.object({
            offsetSeconds: z.number().min(0).optional(),
            text: z.string(),
            detectedLanguage: z.string().optional(),
            isFinal: z.boolean().optional(),
          })
        )
        .optional(),
    }),
  }),
  async (req, res, next) => {
    try {
      const recording = await updateSessionRecording({
        sessionId: req.params.id,
        recId: req.params.recId,
        updates: req.body,
        user: req.user,
      });
      sendSuccess(res, recording);
    } catch (err) {
      next(err);
    }
  }
);

router.post(
  '/sessions/:id/recordings/:recId/transcribe',
  requireAnyPermission(WRITE_PERMS),
  aiRateLimiter,
  validateRequest({
    params: z.object({ id: objectIdSchema, recId: objectIdSchema }),
    body: z.object({ languageCode: z.string().max(32).optional() }),
  }),
  async (req, res, next) => {
    try {
      const recording = await transcribeSessionRecording({
        sessionId: req.params.id,
        recId: req.params.recId,
        languageCode: req.body.languageCode,
        user: req.user,
      });
      sendSuccess(res, recording);
    } catch (err) {
      next(err);
    }
  }
);

router.get(
  '/sessions/:id/recordings/:recId/audio',
  requireAnyPermission(READ_PERMS),
  validateRequest({ params: z.object({ id: objectIdSchema, recId: objectIdSchema }) }),
  async (req, res, next) => {
    try {
      await streamSessionBinary({
        sessionId: req.params.id,
        kind: 'recording',
        itemId: req.params.recId,
        req,
        res,
        user: req.user,
      });
    } catch (err) {
      next(err);
    }
  }
);

// Structured Legal Notes
router.post(
  '/sessions/:id/notes/generate',
  requireAnyPermission(WRITE_PERMS),
  aiRateLimiter,
  validateRequest({
    params: z.object({ id: objectIdSchema }),
    body: z.object({
      incremental: z.boolean().optional().default(false),
      replaceAiDrafts: z.boolean().optional().default(true),
      transcriptOverride: z.string().max(500000).optional(),
    }),
  }),
  async (req, res, next) => {
    try {
      const notes = await generateSessionNotes({
        sessionId: req.params.id,
        incremental: req.body.incremental,
        replaceAiDrafts: req.body.replaceAiDrafts,
        transcriptOverride: req.body.transcriptOverride,
        user: req.user,
      });
      sendSuccess(res, { notes });
    } catch (err) {
      next(err);
    }
  }
);

router.post(
  '/sessions/:id/notes',
  requireAnyPermission(WRITE_PERMS),
  validateRequest({
    params: z.object({ id: objectIdSchema }),
    body: z.object({
      category: z.enum(VOICE_NOTE_CATEGORIES),
      content: z.string().trim().min(1).max(4000),
      documentId: objectIdSchema.optional().nullable(),
      documentName: z.string().max(200).optional(),
      pageNumber: z.number().int().positive().optional().nullable(),
      sectionRef: z.string().max(160).optional(),
      timestampSeconds: z.number().min(0).optional().nullable(),
    }),
  }),
  async (req, res, next) => {
    try {
      const notes = await addManualNote({
        sessionId: req.params.id,
        payload: req.body,
        user: req.user,
      });
      sendSuccess(res, { notes }, 201);
    } catch (err) {
      next(err);
    }
  }
);

router.patch(
  '/sessions/:id/notes/:noteId',
  requireAnyPermission(WRITE_PERMS),
  validateRequest({
    params: z.object({ id: objectIdSchema, noteId: objectIdSchema }),
    body: z.object({
      category: z.enum(VOICE_NOTE_CATEGORIES).optional(),
      content: z.string().trim().min(1).max(4000).optional(),
      isApproved: z.boolean().optional(),
    }),
  }),
  async (req, res, next) => {
    try {
      const notes = await updateSessionNote({
        sessionId: req.params.id,
        noteId: req.params.noteId,
        payload: req.body,
        user: req.user,
      });
      sendSuccess(res, { notes });
    } catch (err) {
      next(err);
    }
  }
);

router.delete(
  '/sessions/:id/notes/:noteId',
  requireAnyPermission(WRITE_PERMS),
  validateRequest({ params: z.object({ id: objectIdSchema, noteId: objectIdSchema }) }),
  async (req, res, next) => {
    try {
      const notes = await deleteSessionNote({
        sessionId: req.params.id,
        noteId: req.params.noteId,
        user: req.user,
      });
      sendSuccess(res, { notes });
    } catch (err) {
      next(err);
    }
  }
);

router.post(
  '/sessions/:id/notes/pdf',
  requireAnyPermission(READ_PERMS),
  validateRequest({ params: z.object({ id: objectIdSchema }) }),
  async (req, res, next) => {
    try {
      const { buffer, fileName } = await exportSessionNotesPdf({
        sessionId: req.params.id,
        user: req.user,
        req,
      });
      res.setHeader('Content-Type', 'application/pdf');
      res.setHeader('Content-Disposition', `attachment; filename="${fileName}"`);
      res.setHeader('Content-Length', buffer.length);
      res.send(buffer);
    } catch (err) {
      next(err);
    }
  }
);

// Narration (TTS)
router.post(
  '/sessions/:id/narrate',
  requireAnyPermission(WRITE_PERMS),
  aiRateLimiter,
  validateRequest({
    params: z.object({ id: objectIdSchema }),
    body: z.object({
      mode: z.enum(['DOCUMENT_FULL', 'DOCUMENT_SUMMARY', 'DOCUMENT_TRANSLATED', 'NOTES']),
      sourceId: z.string().min(1).max(64).optional().default('NOTES'),
      languageCode: z.string().min(2).max(16).optional(),
      voiceName: z.string().min(1).max(64).optional(),
      style: z.enum(['PROFESSIONAL', 'NEUTRAL', 'CONVERSATIONAL']).optional(),
      speakingSpeed: z.number().min(0.75).max(1.5).optional(),
      tone: z.string().max(80).optional(),
      initialSegments: z.number().int().min(1).max(4).optional().default(2),
      force: z.boolean().optional().default(false),
    }),
  }),
  async (req, res, next) => {
    try {
      const track = await narrateSessionContent({
        sessionId: req.params.id,
        ...req.body,
        user: req.user,
      });
      sendSuccess(res, track);
    } catch (err) {
      next(err);
    }
  }
);

router.post(
  '/sessions/:id/narrations/:trackId/segments/:segmentIndex/synthesize',
  requireAnyPermission(WRITE_PERMS),
  aiRateLimiter,
  validateRequest({
    params: z.object({
      id: objectIdSchema,
      trackId: objectIdSchema,
      segmentIndex: z.coerce.number().int().min(0),
    }),
  }),
  async (req, res, next) => {
    try {
      const track = await synthesizeNextNarrationSegment({
        sessionId: req.params.id,
        trackId: req.params.trackId,
        segmentIndex: req.params.segmentIndex,
        user: req.user,
      });
      sendSuccess(res, track);
    } catch (err) {
      next(err);
    }
  }
);

router.get(
  '/sessions/:id/narrations/:trackId/segments/:segId/audio',
  requireAnyPermission(READ_PERMS),
  validateRequest({
    params: z.object({
      id: objectIdSchema,
      trackId: objectIdSchema,
      segId: objectIdSchema,
    }),
  }),
  async (req, res, next) => {
    try {
      await streamSessionBinary({
        sessionId: req.params.id,
        kind: 'narration',
        itemId: req.params.trackId,
        segId: req.params.segId,
        req,
        res,
        user: req.user,
      });
    } catch (err) {
      next(err);
    }
  }
);

export default router;
