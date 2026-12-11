import mongoose from 'mongoose';

const reportSnapshotSchema = new mongoose.Schema(
  {
    reportNumber: { type: String, required: true, unique: true },
    templateId: { type: mongoose.Schema.Types.ObjectId, ref: 'ReportTemplate', required: true },
    templateCode: { type: String, required: true },
    templateName: { type: String, required: true },
    templateVersion: { type: Number, required: true, default: 1 },

    sourceRecords: [
      {
        resourceType: { type: String, enum: ['PROPOSAL', 'PROPERTY'], required: true },
        resourceId: { type: mongoose.Schema.Types.ObjectId, required: true },
        resourceNumber: { type: String, default: '' },
        version: { type: Number, required: true },
      },
    ],

    // Frozen canonical report data model; immutable after issuance
    snapshotData: { type: mongoose.Schema.Types.Mixed, required: true },
    options: {
      includeSections: [{ type: String }],
      includePhotos: { type: Boolean, default: true },
      includeLocation: { type: Boolean, default: true },
    },

    language: { type: String, enum: ['en', 'te', 'hi'], default: 'en' },
    format: { type: String, enum: ['PDF', 'DOCX', 'XLSX', 'CSV'], required: true },

    fileStorageKey: { type: String, default: '' },
    fileName: { type: String, default: '' },
    mimeType: { type: String, default: '' },
    sizeBytes: { type: Number, default: 0 },
    checksum: { type: String, default: '' },

    status: {
      type: String,
      enum: ['QUEUED', 'GENERATING', 'READY', 'FAILED'],
      default: 'QUEUED',
    },
    errorMessage: { type: String, default: '' },

    supersedesReportId: { type: mongoose.Schema.Types.ObjectId, ref: 'ReportSnapshot', default: null },
    generatedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    generatedAt: { type: Date, default: () => new Date() },
  },
  {
    timestamps: true,
    collection: 'reportSnapshots',
  }
);

reportSnapshotSchema.index({ 'sourceRecords.resourceId': 1, generatedAt: -1 });
reportSnapshotSchema.index({ generatedBy: 1, generatedAt: -1 });

export const ReportSnapshot = mongoose.model('ReportSnapshot', reportSnapshotSchema);
