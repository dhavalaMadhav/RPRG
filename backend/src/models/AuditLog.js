import mongoose from 'mongoose';

const auditLogSchema = new mongoose.Schema(
  {
    actorId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    actorName: { type: String, default: '' },
    actorRole: { type: String, default: 'ANONYMOUS' },
    action: { type: String, required: true },
    resourceType: { type: String, required: true },
    resourceId: { type: mongoose.Schema.Types.ObjectId, default: null },
    resourceNumber: { type: String, default: '' },
    description: { type: String, required: true },
    changes: { type: mongoose.Schema.Types.Mixed, default: null },
    result: { type: String, enum: ['SUCCESS', 'DENIED', 'FAILURE'], default: 'SUCCESS' },
    requestId: { type: String, default: '' },
    ipAddress: { type: String, default: '' },
    userAgent: { type: String, default: '' },
    timestamp: { type: Date, default: () => new Date() },
  },
  {
    timestamps: false,
    collection: 'auditLogs',
  }
);

auditLogSchema.index({ timestamp: -1 });
auditLogSchema.index({ actorId: 1, timestamp: -1 });
auditLogSchema.index({ resourceType: 1, resourceId: 1, timestamp: -1 });
auditLogSchema.index({ action: 1, timestamp: -1 });

export const AuditLog = mongoose.model('AuditLog', auditLogSchema);
