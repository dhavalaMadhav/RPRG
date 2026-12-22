import mongoose from 'mongoose';
import { VOICE_NOTE_CATEGORIES } from '../constants/index.js';

const storedFileSchema = {
  storageKind: { type: String, enum: ['gridfs', 's3'], default: 'gridfs' },
  storageKey: { type: String, required: true },
  gridFsId: { type: mongoose.Schema.Types.ObjectId, default: null },
  mimeType: { type: String, required: true },
  detectedMimeType: { type: String, default: '' },
  sizeBytes: { type: Number, required: true, min: 0 },
  sha256: { type: String, default: '' },
};

const documentPageSchema = new mongoose.Schema(
  {
    pageNumber: { type: Number, required: true, min: 1 },
    sectionTitle: { type: String, default: '' },
    text: { type: String, default: '' },
    unreadableFlags: [{ type: String }],
    uncertainSections: [{ type: String }],
  },
  { _id: false }
);

const documentTranslationSegmentSchema = new mongoose.Schema(
  {
    index: { type: Number, required: true },
    pageNumber: { type: Number, default: 1 },
    sectionTitle: { type: String, default: '' },
    originalText: { type: String, default: '' },
    translatedText: { type: String, default: '' },
  },
  { _id: false }
);

const documentTranslationSchema = new mongoose.Schema(
  {
    languageCode: { type: String, required: true },
    languageLabel: { type: String, default: '' },
    translatedText: { type: String, default: '' },
    segments: [documentTranslationSegmentSchema],
    generatedAt: { type: Date, default: Date.now },
    modelUsed: { type: String, default: '' },
  },
  { _id: true }
);

const voiceDocumentSchema = new mongoose.Schema(
  {
    originalFileName: { type: String, required: true },
    ...storedFileSchema,
    extractionStatus: {
      type: String,
      enum: ['PENDING', 'PROCESSING', 'READY', 'FAILED'],
      default: 'PENDING',
    },
    errorMessage: { type: String, default: '' },
    extractedText: {
      fullText: { type: String, default: '' },
      pageCount: { type: Number, default: 0 },
      documentType: { type: String, default: '' },
      pages: [documentPageSchema],
      unreadableFlags: [{ type: String }],
      confidenceNote: { type: String, default: '' },
      extractedAt: { type: Date, default: null },
      modelUsed: { type: String, default: '' },
    },
    summary: {
      overview: { type: String, default: '' },
      importantClauses: [{ type: String }],
      observations: [{ type: String }],
      uncertaintyFlags: [{ type: String }],
      isAiDraft: { type: Boolean, default: true },
      generatedAt: { type: Date, default: null },
      modelUsed: { type: String, default: '' },
    },
    translations: [documentTranslationSchema],
    uploadedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  },
  { timestamps: true }
);

const transcriptSegmentSchema = new mongoose.Schema(
  {
    offsetSeconds: { type: Number, default: 0 },
    text: { type: String, required: true },
    detectedLanguage: { type: String, default: '' },
    isFinal: { type: Boolean, default: true },
  },
  { _id: false }
);

const voiceRecordingSchema = new mongoose.Schema(
  {
    title: { type: String, default: 'Legal Opinion Recording' },
    originalFileName: { type: String, required: true },
    ...storedFileSchema,
    durationSeconds: { type: Number, default: 0, min: 0 },
    inputLanguage: { type: String, default: 'auto' },
    detectedLanguage: { type: String, default: '' },
    originalTranscript: { type: String, default: '' },
    editedTranscript: { type: String, default: '' },
    transcriptSegments: [transcriptSegmentSchema],
    recordedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  },
  { timestamps: true }
);

const voiceNoteSchema = new mongoose.Schema(
  {
    category: {
      type: String,
      enum: VOICE_NOTE_CATEGORIES,
      required: true,
    },
    content: { type: String, required: true, trim: true },
    sourceType: {
      type: String,
      enum: ['AI_RECORDING', 'AI_DOCUMENT', 'MANUAL'],
      default: 'AI_RECORDING',
    },
    isAiDraft: { type: Boolean, default: true },
    isApproved: { type: Boolean, default: false },
    approvedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    approvedAt: { type: Date, default: null },
    documentId: { type: mongoose.Schema.Types.ObjectId, default: null },
    documentName: { type: String, default: '' },
    pageNumber: { type: Number, default: null },
    sectionRef: { type: String, default: '' },
    recordingId: { type: mongoose.Schema.Types.ObjectId, default: null },
    timestampSeconds: { type: Number, default: null },
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    updatedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
  },
  { timestamps: true }
);

const narrationSegmentSchema = new mongoose.Schema(
  {
    index: { type: Number, required: true },
    title: { type: String, default: '' },
    pageNumber: { type: Number, default: null },
    text: { type: String, required: true },
    storageKind: { type: String, enum: ['gridfs', 's3'], default: 'gridfs' },
    storageKey: { type: String, required: true },
    gridFsId: { type: mongoose.Schema.Types.ObjectId, default: null },
    mimeType: { type: String, default: 'audio/wav' },
    sizeBytes: { type: Number, default: 0 },
    durationSeconds: { type: Number, default: 0 },
  },
  { _id: true }
);

const narrationTrackSchema = new mongoose.Schema(
  {
    cacheKey: { type: String, required: true },
    mode: {
      type: String,
      enum: ['DOCUMENT_FULL', 'DOCUMENT_SUMMARY', 'DOCUMENT_TRANSLATED', 'NOTES'],
      required: true,
    },
    sourceId: { type: String, required: true },
    sourceLabel: { type: String, default: '' },
    languageCode: { type: String, required: true },
    voiceName: { type: String, required: true },
    style: { type: String, default: 'PROFESSIONAL' },
    speakingSpeed: { type: Number, default: 1.0 },
    totalSegments: { type: Number, default: 0 },
    plannedSegments: [
      {
        index: { type: Number, required: true },
        title: { type: String, default: '' },
        pageNumber: { type: Number, default: null },
        text: { type: String, required: true },
      },
    ],
    segments: [narrationSegmentSchema],
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  },
  { timestamps: true }
);

const voiceSessionSchema = new mongoose.Schema(
  {
    sessionCode: { type: String, required: true, unique: true, index: true },
    title: { type: String, required: true, trim: true, default: 'Untitled Legal Session' },
    linkedPropertyId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Property',
      default: null,
      index: true,
    },
    linkedProposalId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'LoanProposal',
      default: null,
      index: true,
    },
    status: {
      type: String,
      enum: ['DRAFT', 'IN_PROGRESS', 'REVIEWED', 'COMPLETED'],
      default: 'DRAFT',
      index: true,
    },
    consentConfirmedAt: { type: Date, default: null },
    reviewedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    reviewedAt: { type: Date, default: null },
    languagePreferences: {
      recordingLanguage: { type: String, default: 'auto' },
      transcriptionLanguage: { type: String, default: 'en-IN' },
      narrationLanguage: { type: String, default: 'en-IN' },
    },
    voicePreferences: {
      voiceName: { type: String, default: 'Kore' },
      gender: { type: String, enum: ['FEMALE', 'MALE', 'NEUTRAL'], default: 'FEMALE' },
      style: { type: String, enum: ['PROFESSIONAL', 'NEUTRAL', 'CONVERSATIONAL'], default: 'PROFESSIONAL' },
      speakingSpeed: { type: Number, default: 1.0, min: 0.75, max: 1.5 },
      tone: { type: String, default: 'Clear Legal' },
    },
    liveDraftTranscript: { type: String, default: '' },
    liveEditedTranscript: { type: String, default: '' },
    documents: [voiceDocumentSchema],
    recordings: [voiceRecordingSchema],
    notes: [voiceNoteSchema],
    narrations: [narrationTrackSchema],
    version: { type: Number, default: 1 },
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    updatedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    deletedAt: { type: Date, default: null, index: true },
    deletedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
  },
  { timestamps: true }
);

voiceSessionSchema.index({ createdAt: -1, deletedAt: 1 });
voiceSessionSchema.index({ title: 'text', sessionCode: 'text' });

export const VoiceSession = mongoose.model('VoiceSession', voiceSessionSchema);
