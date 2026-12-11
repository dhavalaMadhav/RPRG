import mongoose from 'mongoose';
import { JOB_STATUS, JOB_TYPES } from '../constants/index.js';

const jobSchema = new mongoose.Schema(
  {
    type: { type: String, enum: Object.values(JOB_TYPES), required: true },
    payload: { type: mongoose.Schema.Types.Mixed, required: true },
    status: {
      type: String,
      enum: Object.values(JOB_STATUS),
      default: JOB_STATUS.QUEUED,
    },
    attempts: { type: Number, default: 0 },
    maxAttempts: { type: Number, default: 4 },
    runAt: { type: Date, default: () => new Date() },
    leaseUntil: { type: Date, default: null },
    workerId: { type: String, default: null },
    idempotencyKey: { type: String, default: null },
    lastError: { type: String, default: null },
    result: { type: mongoose.Schema.Types.Mixed, default: null },
    completedAt: { type: Date, default: null },
  },
  {
    timestamps: true,
    collection: 'jobs',
  }
);

jobSchema.index({ status: 1, runAt: 1, leaseUntil: 1 });
jobSchema.index({ idempotencyKey: 1 }, { unique: true, sparse: true });

export const Job = mongoose.model('Job', jobSchema);
