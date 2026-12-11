import mongoose from 'mongoose';

const recordVersionSchema = new mongoose.Schema(
  {
    resourceType: { type: String, enum: ['PROPOSAL', 'PROPERTY'], required: true },
    resourceId: { type: mongoose.Schema.Types.ObjectId, required: true },
    resourceNumber: { type: String, required: true },
    version: { type: Number, required: true },
    changeSummary: { type: String, default: '' },
    diff: { type: mongoose.Schema.Types.Mixed, default: {} },
    // Snapshot has sensitive KYC fields masked/redacted
    snapshot: { type: mongoose.Schema.Types.Mixed, required: true },
    modifiedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    modifiedAt: { type: Date, default: () => new Date() },
  },
  {
    timestamps: false,
    collection: 'recordVersions',
  }
);

recordVersionSchema.index({ resourceType: 1, resourceId: 1, version: 1 }, { unique: true });
recordVersionSchema.index({ resourceId: 1, modifiedAt: -1 });

export const RecordVersion = mongoose.model('RecordVersion', recordVersionSchema);
