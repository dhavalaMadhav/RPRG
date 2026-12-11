import { Job } from '../models/index.js';
import { JOB_STATUS } from '../constants/index.js';

export async function enqueueJob({ type, payload, idempotencyKey = null, maxAttempts = 4, runAt = new Date() }) {
  if (idempotencyKey) {
    const existing = await Job.findOne({ idempotencyKey });
    if (existing) return existing;
  }
  return Job.create({
    type,
    payload,
    status: JOB_STATUS.QUEUED,
    attempts: 0,
    maxAttempts,
    runAt,
    idempotencyKey,
  });
}

/**
 * Atomically claims the next eligible queued job or expired-lease running job.
 */
export async function claimNextJob(workerId, leaseDurationMs = 120000) {
  const now = new Date();
  const leaseUntil = new Date(now.getTime() + leaseDurationMs);

  return Job.findOneAndUpdate(
    {
      $or: [
        { status: JOB_STATUS.QUEUED, runAt: { $lte: now } },
        { status: JOB_STATUS.RUNNING, leaseUntil: { $lt: now } },
      ],
    },
    {
      $set: {
        status: JOB_STATUS.RUNNING,
        workerId,
        leaseUntil,
      },
      $inc: { attempts: 1 },
    },
    {
      sort: { runAt: 1, createdAt: 1 },
      new: true,
    }
  );
}

export async function completeJob(jobId, result = null) {
  return Job.findByIdAndUpdate(
    jobId,
    {
      $set: {
        status: JOB_STATUS.COMPLETED,
        result,
        completedAt: new Date(),
        leaseUntil: null,
      },
    },
    { new: true }
  );
}

export async function failJob(job, err) {
  const message = err?.message ? String(err.message).slice(0, 1000) : 'Unknown job error';
  if (job.attempts < job.maxAttempts) {
    const backoffMs = Math.min(300000, Math.pow(2, job.attempts) * 5000);
    return Job.findByIdAndUpdate(
      job._id,
      {
        $set: {
          status: JOB_STATUS.QUEUED,
          runAt: new Date(Date.now() + backoffMs),
          leaseUntil: null,
          lastError: message,
        },
      },
      { new: true }
    );
  }

  return Job.findByIdAndUpdate(
    job._id,
    {
      $set: {
        status: JOB_STATUS.FAILED,
        leaseUntil: null,
        lastError: message,
      },
    },
    { new: true }
  );
}
