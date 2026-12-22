import crypto from 'crypto';
import mongoose from 'mongoose';
import { getEnv } from '../config/env.js';
import { getStorageAdapter } from '../storage/storageAdapter.js';

let gridFsBucket = null;

function getGridFsBucket() {
  if (!mongoose.connection?.db) {
    throw new Error('MongoDB connection is not ready for GridFS voice storage.');
  }
  if (!gridFsBucket || gridFsBucket.s.db !== mongoose.connection.db) {
    gridFsBucket = new mongoose.mongo.GridFSBucket(mongoose.connection.db, {
      bucketName: 'voice_media',
    });
  }
  return gridFsBucket;
}

export function resetVoiceStorageBucket() {
  gridFsBucket = null;
}

/**
 * Permanently stores uploaded documents, recorded audio, and generated TTS audio
 * using S3 (when configured) or MongoDB GridFS so files survive stateless Render restarts.
 */
export async function putVoiceFile({ key, buffer, mimeType, metadata = {} }) {
  const env = getEnv();
  const sha256 = crypto.createHash('sha256').update(buffer).digest('hex');

  if (env.STORAGE_DRIVER === 's3') {
    const adapter = getStorageAdapter();
    await adapter.putBuffer(key, buffer, mimeType);
    return {
      storageKind: 's3',
      storageKey: key,
      gridFsId: null,
      mimeType,
      sizeBytes: buffer.length,
      sha256,
    };
  }

  const bucket = getGridFsBucket();
  const gridFsId = await new Promise((resolve, reject) => {
    const uploadStream = bucket.openUploadStream(key, {
      contentType: mimeType,
      metadata: { ...metadata, mimeType, sha256 },
    });
    uploadStream.on('error', reject);
    uploadStream.on('finish', () => resolve(uploadStream.id));
    uploadStream.end(buffer);
  });

  return {
    storageKind: 'gridfs',
    storageKey: key,
    gridFsId,
    mimeType,
    sizeBytes: buffer.length,
    sha256,
  };
}

export async function getVoiceFileBuffer(fileDoc) {
  if (!fileDoc) throw new Error('Missing file descriptor.');
  if (fileDoc.storageKind === 's3') {
    const adapter = getStorageAdapter();
    return adapter.getBuffer(fileDoc.storageKey);
  }

  const bucket = getGridFsBucket();
  const objectId =
    typeof fileDoc.gridFsId === 'string'
      ? new mongoose.Types.ObjectId(fileDoc.gridFsId)
      : fileDoc.gridFsId;

  return new Promise((resolve, reject) => {
    const chunks = [];
    const stream = bucket.openDownloadStream(objectId);
    stream.on('data', (chunk) => chunks.push(chunk));
    stream.on('error', reject);
    stream.on('end', () => resolve(Buffer.concat(chunks)));
  });
}

export function openVoiceFileStream(fileDoc, range = null) {
  if (fileDoc.storageKind === 's3') {
    // Callers with S3 can buffer or stream cleanly
    return null;
  }
  const bucket = getGridFsBucket();
  const objectId =
    typeof fileDoc.gridFsId === 'string'
      ? new mongoose.Types.ObjectId(fileDoc.gridFsId)
      : fileDoc.gridFsId;

  const opts = range
    ? { start: range.start, end: range.end + 1 }
    : undefined;
  return bucket.openDownloadStream(objectId, opts);
}

export async function deleteVoiceFile(fileDoc) {
  if (!fileDoc) return;
  if (fileDoc.storageKind === 's3') {
    const adapter = getStorageAdapter();
    await adapter.delete(fileDoc.storageKey).catch(() => {});
    return;
  }
  if (!fileDoc.gridFsId) return;
  try {
    const bucket = getGridFsBucket();
    const objectId =
      typeof fileDoc.gridFsId === 'string'
        ? new mongoose.Types.ObjectId(fileDoc.gridFsId)
        : fileDoc.gridFsId;
    await bucket.delete(objectId);
  } catch {
    // Ignore missing GridFS files during cleanup
  }
}
