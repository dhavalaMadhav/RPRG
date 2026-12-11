import os from 'os';
import { loadEnv } from './config/env.js';
import { getLogger } from './config/logger.js';
import { connectDatabase, disconnectDatabase } from './database/connection.js';
import { claimNextJob, completeJob, failJob } from './services/job.service.js';
import { processMediaJob } from './workers/mediaProcessor.js';
import { renderSnapshotFile } from './services/report.service.js';
import { ReportSnapshot } from './models/index.js';
import { JOB_TYPES } from './constants/index.js';

const workerId = `${os.hostname()}-${process.pid}`;
let shuttingDown = false;

export async function processSingleJob(job, options = {}) {
  if (job.type === JOB_TYPES.SCAN_AND_PROCESS_MEDIA) {
    return processMediaJob({
      ...job.payload,
      scannerOverride: options.scannerOverride || null,
    });
  }
  if (job.type === JOB_TYPES.GENERATE_REPORT) {
    const snapshot = await ReportSnapshot.findById(job.payload.snapshotId);
    if (!snapshot) return { skipped: true };
    await renderSnapshotFile(snapshot, job.payload.actorName || 'System');
    return { reportNumber: snapshot.reportNumber };
  }
  return { skipped: true };
}

async function pollLoop() {
  const logger = getLogger();
  while (!shuttingDown) {
    try {
      const job = await claimNextJob(workerId, 120000);
      if (!job) {
        await new Promise((r) => setTimeout(r, 2000));
        continue;
      }

      logger.info({ jobId: job._id, type: job.type, attempt: job.attempts }, 'Processing background job');
      try {
        const result = await processSingleJob(job);
        await completeJob(job._id, result);
        logger.info({ jobId: job._id, type: job.type }, 'Background job completed');
      } catch (err) {
        logger.error({ err, jobId: job._id, type: job.type }, 'Background job failed');
        await failJob(job, err);
      }
    } catch (loopErr) {
      logger.error({ loopErr }, 'Worker loop error');
      await new Promise((r) => setTimeout(r, 4000));
    }
  }
}

async function main() {
  loadEnv();
  const logger = getLogger();
  await connectDatabase();
  logger.info({ workerId }, 'RPRG background worker started');

  const shutdown = async (signal) => {
    logger.info({ signal }, 'Worker shutting down gracefully');
    shuttingDown = true;
    await disconnectDatabase();
    process.exit(0);
  };

  process.on('SIGINT', () => shutdown('SIGINT'));
  process.on('SIGTERM', () => shutdown('SIGTERM'));

  await pollLoop();
}

// Run only when executed directly as worker entrypoint
if (import.meta.url === `file://${process.argv[1]?.replace(/\\/g, '/')}` || process.argv[1]?.endsWith('worker.js')) {
  main().catch((err) => {
    console.error('Worker startup failed:', err);
    process.exit(1);
  });
}
