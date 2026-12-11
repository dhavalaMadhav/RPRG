import mongoose from 'mongoose';
import { MEDIA_STATUS } from '../constants/index.js';

const mediaFileSchema = new mongoose.Schema(
  {
    resourceType: { type: String, enum: ['PROPERTY', 'PROPOSAL', 'PARTY'], required: true },
    resourceId: { type: mongoose.Schema.Types.ObjectId, required: true },
    mediaType: { type: String, enum: ['IMAGE', 'VIDEO'], required: true },

    originalFileName: { type: String, required: true, trim: true },
    storageKey: { type: String, required: true },
    declaredMimeType: { type: String, required: true },
    detectedMimeType: { type: String, default: '' },
    sizeBytes: { type: Number, required: true },
    uploadedBytes: { type: Number, default: 0 },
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

    thumbnailKey: { type: String, default: '' },
    previewKey: { type: String, default: '' },
    metadata: { type: mongoose.Schema.Types.Mixed, default: {} },

    uploadSession: {
      uploadId: { type: String, default: '' },
      chunkSize: { type: Number, default: 0 },
      totalParts: { type: Number, default: 0 },
      receivedParts: [{ type: Number }],
      s3UploadId: { type: String, default: '' },
      expiresAt: { type: Date, default: null },
    },

    uploadedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    deletedAt: { type: Date, default: null },
    deletedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
  },
  {
    timestamps: true,
    collection: 'mediaFiles',
  }
);

mediaFileSchema.index({ resourceType: 1, resourceId: 1, mediaType: 1, status: 1, deletedAt: 1 });
mediaFileSchema.index({ status: 1, createdAt: 1 });

export const MediaFile = mongoose.model('MediaFile', mediaFileSchema);
