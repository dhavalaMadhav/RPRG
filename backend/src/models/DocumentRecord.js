import mongoose from 'mongoose';
import { MEDIA_STATUS } from '../constants/index.js';

const documentRecordSchema = new mongoose.Schema(
  {
    resourceType: { type: String, enum: ['PROPERTY', 'PROPOSAL', 'PARTY'], required: true },
    resourceId: { type: mongoose.Schema.Types.ObjectId, required: true },
    categoryId: { type: mongoose.Schema.Types.ObjectId, ref: 'MasterData', default: null },
    categoryLabel: { type: String, trim: true, default: 'Supporting Document' },

    originalFileName: { type: String, required: true, trim: true },
    storageKey: { type: String, required: true },
    declaredMimeType: { type: String, required: true },
    detectedMimeType: { type: String, default: '' },
    sizeBytes: { type: Number, required: true },
    checksum: { type: String, default: '' },

    caption: { type: String, trim: true, default: '' },
    description: { type: String, trim: true, default: '' },

    status: {
      type: String,
      enum: Object.values(MEDIA_STATUS),
      default: MEDIA_STATUS.PENDING_UPLOAD,
    },
    scanResult: { type: String, default: '' },
    failureReason: { type: String, default: '' },

    uploadSession: {
      uploadId: { type: String, default: '' },
      totalParts: { type: Number, default: 0 },
      receivedParts: [{ type: Number }],
      expiresAt: { type: Date, default: null },
    },

    uploadedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    deletedAt: { type: Date, default: null },
    deletedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
  },
  {
    timestamps: true,
    collection: 'documents',
  }
);

documentRecordSchema.index({ resourceType: 1, resourceId: 1, status: 1, deletedAt: 1 });
documentRecordSchema.index({ status: 1, createdAt: 1 });

export const DocumentRecord = mongoose.model('DocumentRecord', documentRecordSchema);
