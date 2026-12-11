import fs from 'fs/promises';
import path from 'path';
import os from 'os';
import { fileTypeFromBuffer } from 'file-type';
import NodeClam from 'clamscan';
import sharp from 'sharp';
import ffmpeg from 'fluent-ffmpeg';
import { MediaFile, DocumentRecord } from '../models/index.js';
import { getStorageAdapter } from '../storage/storageAdapter.js';
import { MEDIA_STATUS } from '../constants/index.js';
import { getEnv } from '../config/env.js';
import { getLogger } from '../config/logger.js';

const EXPECTED_MIMES = {
  IMAGE: new Set(['image/jpeg', 'image/png', 'image/webp']),
  VIDEO: new Set(['video/mp4', 'video/quicktime', 'video/webm']),
  DOCUMENT: new Set([
    'application/pdf',
    'application/msword',
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    'image/jpeg',
    'image/png',
  ]),
};

async function scanWithClamAv(buffer) {
  const env = getEnv();
  if (!env.CLAMAV_ENABLED) {
    throw new Error('Malware scanning is disabled (CLAMAV_ENABLED=false); failing closed.');
  }

  const clam = await new NodeClam().init({
    removeInfected: false,
    quarantineInfected: false,
    clamdscan: {
      host: env.CLAMAV_HOST,
      port: env.CLAMAV_PORT,
      timeout: 30000,
      active: true,
    },
    preference: 'clamdscan',
  });

  const tmpPath = path.join(os.tmpdir(), `rprg_scan_${Date.now()}_${Math.random().toString(36).slice(2)}`);
  await fs.writeFile(tmpPath, buffer);
  try {
    const { isInfected, viruses } = await clam.isInfected(tmpPath);
    return { isInfected: Boolean(isInfected), viruses: viruses || [] };
  } finally {
    await fs.rm(tmpPath, { force: true });
  }
}

export async function processMediaJob({ recordId, kind, scannerOverride = null }) {
  const logger = getLogger();
  const Model = kind === 'DOCUMENT' ? DocumentRecord : MediaFile;
  const record = await Model.findById(recordId);
  if (!record || record.deletedAt) return { skipped: true };

  const storage = getStorageAdapter();
  const buffer = await storage.getBuffer(record.storageKey);

  // 1. Validate magic bytes (not trusting file extension or declared MIME alone)
  const detected = await fileTypeFromBuffer(buffer);
  const effectiveMime = detected?.mime || record.declaredMimeType;

  // Allow plain DOCX/DOC zip detection or PDF/image/video magic check
  const allowedSet = EXPECTED_MIMES[kind];
  const isDocxZip =
    kind === 'DOCUMENT' &&
    detected?.mime === 'application/zip' &&
    record.declaredMimeType === 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';

  if (!isDocxZip && (!detected || !allowedSet.has(detected.mime))) {
    record.status = MEDIA_STATUS.FAILED;
    record.detectedMimeType = detected?.mime || 'unknown';
    record.failureReason = `File signature mismatch: detected ${detected?.mime || 'unknown'}, declared ${record.declaredMimeType}`;
    await record.save();
    return { status: 'FAILED', reason: record.failureReason };
  }

  record.detectedMimeType = isDocxZip ? record.declaredMimeType : effectiveMime;
  record.status = MEDIA_STATUS.SCANNING;
  await record.save();

  // 2. Malware scan (fail closed if ClamAV unavailable)
  try {
    const scanFn = scannerOverride || scanWithClamAv;
    const scanResult = await scanFn(buffer);
    if (scanResult.isInfected) {
      record.status = MEDIA_STATUS.INFECTED;
      record.scanResult = `INFECTED: ${(scanResult.viruses || []).join(', ')}`;
      record.failureReason = 'File quarantined due to malware detection.';
      await record.save();
      await storage.delete(record.storageKey).catch(() => {});
      return { status: 'INFECTED' };
    }
    record.scanResult = 'CLEAN';
  } catch (err) {
    logger.error({ err, recordId }, 'Malware scanner unavailable or failed — failing closed');
    record.status = MEDIA_STATUS.FAILED;
    record.failureReason = `Malware scan failed: ${err.message}`;
    await record.save();
    throw err;
  }

  // 3. Derivative generation (preserve original evidence file untouched)
  record.status = MEDIA_STATUS.PROCESSING;
  await record.save();

  try {
    if (kind === 'IMAGE') {
      const meta = await sharp(buffer).metadata();
      const thumbBuf = await sharp(buffer)
        .rotate()
        .resize(400, 300, { fit: 'cover' })
        .webp({ quality: 80 })
        .toBuffer();
      const previewBuf = await sharp(buffer)
        .rotate()
        .resize(1400, 1050, { fit: 'inside', withoutEnlargement: true })
        .webp({ quality: 85 })
        .toBuffer();

      const thumbKey = `${record.storageKey}.thumb.webp`;
      const previewKey = `${record.storageKey}.preview.webp`;
      await Promise.all([
        storage.putBuffer(thumbKey, thumbBuf, 'image/webp'),
        storage.putBuffer(previewKey, previewBuf, 'image/webp'),
      ]);
      record.thumbnailKey = thumbKey;
      record.previewKey = previewKey;
      record.metadata = { width: meta.width, height: meta.height, format: meta.format };
    } else if (kind === 'VIDEO') {
      const tmpIn = path.join(os.tmpdir(), `rprg_vid_${recordId}`);
      const tmpThumb = `${tmpIn}.jpg`;
      await fs.writeFile(tmpIn, buffer);
      try {
        await new Promise((resolve, reject) => {
          ffmpeg(tmpIn)
            .screenshots({
              count: 1,
              timemarks: ['00:00:01'],
              filename: path.basename(tmpThumb),
              folder: path.dirname(tmpThumb),
              size: '480x270',
            })
            .on('end', resolve)
            .on('error', reject);
        });
        const thumbRaw = await fs.readFile(tmpThumb);
        const thumbWebp = await sharp(thumbRaw).webp({ quality: 80 }).toBuffer();
        const thumbKey = `${record.storageKey}.thumb.webp`;
        await storage.putBuffer(thumbKey, thumbWebp, 'image/webp');
        record.thumbnailKey = thumbKey;
      } catch (vidErr) {
        logger.warn({ vidErr, recordId }, 'FFmpeg thumbnail extraction skipped (FFmpeg not installed or short clip)');
      } finally {
        await fs.rm(tmpIn, { force: true });
        await fs.rm(tmpThumb, { force: true });
      }
    }

    record.status = MEDIA_STATUS.CLEAN;
    record.failureReason = '';
    await record.save();
    return { status: 'CLEAN' };
  } catch (err) {
    record.status = MEDIA_STATUS.FAILED;
    record.failureReason = `Media processing error: ${err.message}`;
    await record.save();
    throw err;
  }
}
