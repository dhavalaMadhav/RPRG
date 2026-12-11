import fs from 'fs/promises';
import fsSync from 'fs';
import path from 'path';
import crypto from 'crypto';
import {
  S3Client,
  PutObjectCommand,
  GetObjectCommand,
  DeleteObjectCommand,
  CreateMultipartUploadCommand,
  UploadPartCommand,
  CompleteMultipartUploadCommand,
  AbortMultipartUploadCommand,
} from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import { getEnv } from '../config/env.js';

function sanitizeStorageKey(key) {
  const normalized = path.posix.normalize(String(key).replace(/\\/g, '/'));
  if (normalized.startsWith('..') || path.isAbsolute(normalized)) {
    throw new Error('Invalid storage key path.');
  }
  return normalized;
}

class LocalStorageAdapter {
  constructor(basePath) {
    this.basePath = path.resolve(basePath);
  }

  resolvePath(key) {
    const safe = sanitizeStorageKey(key);
    const full = path.resolve(this.basePath, safe);
    if (!full.startsWith(this.basePath)) {
      throw new Error('Path traversal blocked.');
    }
    return full;
  }

  async putBuffer(key, buffer) {
    const full = this.resolvePath(key);
    await fs.mkdir(path.dirname(full), { recursive: true });
    await fs.writeFile(full, buffer);
    return { sizeBytes: buffer.length };
  }

  async putPart(uploadId, partNumber, buffer) {
    const partPath = this.resolvePath(`_chunks/${uploadId}/part_${partNumber}`);
    await fs.mkdir(path.dirname(partPath), { recursive: true });
    await fs.writeFile(partPath, buffer);
  }

  async assembleParts(uploadId, totalParts, targetKey) {
    const targetPath = this.resolvePath(targetKey);
    await fs.mkdir(path.dirname(targetPath), { recursive: true });
    const writeStream = fsSync.createWriteStream(targetPath);
    const hash = crypto.createHash('sha256');
    let totalBytes = 0;

    for (let i = 1; i <= totalParts; i++) {
      const partPath = this.resolvePath(`_chunks/${uploadId}/part_${i}`);
      const buf = await fs.readFile(partPath);
      totalBytes += buf.length;
      hash.update(buf);
      await new Promise((resolve, reject) => {
        writeStream.write(buf, (err) => (err ? reject(err) : resolve()));
      });
    }

    await new Promise((resolve, reject) => {
      writeStream.end((err) => (err ? reject(err) : resolve()));
    });

    await fs.rm(this.resolvePath(`_chunks/${uploadId}`), { recursive: true, force: true });
    return { sizeBytes: totalBytes, checksum: hash.digest('hex') };
  }

  async abortUpload(uploadId) {
    await fs.rm(this.resolvePath(`_chunks/${uploadId}`), { recursive: true, force: true });
  }

  async getBuffer(key) {
    const full = this.resolvePath(key);
    return fs.readFile(full);
  }

  createReadStream(key, range = null) {
    const full = this.resolvePath(key);
    return fsSync.createReadStream(full, range || undefined);
  }

  async stat(key) {
    const full = this.resolvePath(key);
    return fs.stat(full);
  }

  async delete(key) {
    const full = this.resolvePath(key);
    await fs.rm(full, { force: true });
  }
}

class S3StorageAdapter {
  constructor({ bucket, region, kmsKeyId }) {
    this.bucket = bucket;
    this.kmsKeyId = kmsKeyId;
    this.client = new S3Client({ region });
  }

  async putBuffer(key, buffer, contentType = 'application/octet-stream') {
    const safeKey = sanitizeStorageKey(key);
    await this.client.send(
      new PutObjectCommand({
        Bucket: this.bucket,
        Key: safeKey,
        Body: buffer,
        ContentType: contentType,
        ...(this.kmsKeyId ? { ServerSideEncryption: 'aws:kms', SSEKMSKeyId: this.kmsKeyId } : { ServerSideEncryption: 'AES256' }),
      })
    );
    return { sizeBytes: buffer.length };
  }

  async initiateMultipart(key, contentType) {
    const res = await this.client.send(
      new CreateMultipartUploadCommand({
        Bucket: this.bucket,
        Key: sanitizeStorageKey(key),
        ContentType: contentType,
        ...(this.kmsKeyId ? { ServerSideEncryption: 'aws:kms', SSEKMSKeyId: this.kmsKeyId } : { ServerSideEncryption: 'AES256' }),
      })
    );
    return res.UploadId;
  }

  async getPresignedPartUrl(key, uploadId, partNumber) {
    return getSignedUrl(
      this.client,
      new UploadPartCommand({
        Bucket: this.bucket,
        Key: sanitizeStorageKey(key),
        UploadId: uploadId,
        PartNumber: partNumber,
      }),
      { expiresIn: 900 }
    );
  }

  async completeMultipart(key, uploadId, parts) {
    await this.client.send(
      new CompleteMultipartUploadCommand({
        Bucket: this.bucket,
        Key: sanitizeStorageKey(key),
        UploadId: uploadId,
        MultipartUpload: { Parts: parts },
      })
    );
  }

  async abortMultipart(key, uploadId) {
    await this.client.send(
      new AbortMultipartUploadCommand({
        Bucket: this.bucket,
        Key: sanitizeStorageKey(key),
        UploadId: uploadId,
      })
    );
  }

  async getPresignedDownloadUrl(key, fileName) {
    return getSignedUrl(
      this.client,
      new GetObjectCommand({
        Bucket: this.bucket,
        Key: sanitizeStorageKey(key),
        ResponseContentDisposition: `inline; filename="${encodeURIComponent(fileName)}"`,
      }),
      { expiresIn: 300 }
    );
  }

  async getBuffer(key) {
    const res = await this.client.send(
      new GetObjectCommand({
        Bucket: this.bucket,
        Key: sanitizeStorageKey(key),
      })
    );
    const chunks = [];
    for await (const chunk of res.Body) {
      chunks.push(chunk);
    }
    return Buffer.concat(chunks);
  }

  async delete(key) {
    await this.client.send(
      new DeleteObjectCommand({
        Bucket: this.bucket,
        Key: sanitizeStorageKey(key),
      })
    );
  }
}

let adapterInstance = null;

export function getStorageAdapter() {
  if (!adapterInstance) {
    const env = getEnv();
    if (env.STORAGE_DRIVER === 's3') {
      adapterInstance = new S3StorageAdapter({
        bucket: env.AWS_S3_BUCKET,
        region: env.AWS_REGION,
        kmsKeyId: env.AWS_KMS_KEY_ID,
      });
    } else {
      adapterInstance = new LocalStorageAdapter(env.LOCAL_STORAGE_PATH);
    }
  }
  return adapterInstance;
}

export function resetStorageAdapter() {
  adapterInstance = null;
}
