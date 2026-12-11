import crypto from 'crypto';
import { KMSClient, GenerateDataKeyCommand, DecryptCommand } from '@aws-sdk/client-kms';
import { getEnv } from '../../config/env.js';

function deriveKey32(secret) {
  return crypto.createHash('sha256').update(secret, 'utf8').digest();
}

let kmsClient = null;
function getKmsClient(region) {
  if (!kmsClient) {
    kmsClient = new KMSClient({ region });
  }
  return kmsClient;
}

/**
 * Encrypts sensitive plaintext using AES-256-GCM.
 * When AWS_KMS_KEY_ID is configured in production, uses KMS envelope encryption.
 * Otherwise uses local FIELD_ENCRYPTION_KEY (or specified key) with a random 12-byte IV.
 */
export async function encryptSensitiveField(plaintext, { keyOverride = null, keyVersion = 'v1' } = {}) {
  if (!plaintext) return null;
  const env = getEnv();
  const iv = crypto.randomBytes(12);

  if (!keyOverride && env.AWS_KMS_KEY_ID && env.NODE_ENV === 'production') {
    const kms = getKmsClient(env.AWS_REGION);
    const dataKey = await kms.send(
      new GenerateDataKeyCommand({
        KeyId: env.AWS_KMS_KEY_ID,
        KeySpec: 'AES_256',
      })
    );
    const cipher = crypto.createCipheriv('aes-256-gcm', Buffer.from(dataKey.Plaintext), iv);
    const encrypted = Buffer.concat([cipher.update(String(plaintext), 'utf8'), cipher.final()]);
    const authTag = cipher.getAuthTag();
    return {
      ciphertext: encrypted.toString('base64'),
      iv: iv.toString('base64'),
      authTag: authTag.toString('base64'),
      encryptedDataKey: Buffer.from(dataKey.CiphertextBlob).toString('base64'),
      keyVersion: `kms:${keyVersion}`,
    };
  }

  const key = deriveKey32(keyOverride || env.FIELD_ENCRYPTION_KEY);
  const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
  const encrypted = Buffer.concat([cipher.update(String(plaintext), 'utf8'), cipher.final()]);
  const authTag = cipher.getAuthTag();

  return {
    ciphertext: encrypted.toString('base64'),
    iv: iv.toString('base64'),
    authTag: authTag.toString('base64'),
    keyVersion,
  };
}

export async function decryptSensitiveField(payload, { keyOverride = null } = {}) {
  if (!payload || !payload.ciphertext || !payload.iv || !payload.authTag) return null;
  const env = getEnv();
  const iv = Buffer.from(payload.iv, 'base64');
  const authTag = Buffer.from(payload.authTag, 'base64');
  const ciphertext = Buffer.from(payload.ciphertext, 'base64');

  let key;
  if (payload.encryptedDataKey && payload.keyVersion?.startsWith('kms:')) {
    const kms = getKmsClient(env.AWS_REGION);
    const decKey = await kms.send(
      new DecryptCommand({
        CiphertextBlob: Buffer.from(payload.encryptedDataKey, 'base64'),
      })
    );
    key = Buffer.from(decKey.Plaintext);
  } else {
    key = deriveKey32(keyOverride || env.FIELD_ENCRYPTION_KEY);
  }

  const decipher = crypto.createDecipheriv('aes-256-gcm', key, iv);
  decipher.setAuthTag(authTag);
  const decrypted = Buffer.concat([decipher.update(ciphertext), decipher.final()]);
  return decrypted.toString('utf8');
}

export function normalizePAN(pan) {
  if (!pan) return '';
  return String(pan).trim().toUpperCase().replace(/\s+/g, '');
}

export function maskPAN(pan) {
  const norm = normalizePAN(pan);
  if (!norm || norm.length < 4) return '**********';
  return `${'*'.repeat(Math.max(0, norm.length - 4))}${norm.slice(-4)}`;
}

export function computePanBlindIndex(pan) {
  const norm = normalizePAN(pan);
  if (!norm) return null;
  const env = getEnv();
  return crypto.createHmac('sha256', env.PAN_SEARCH_HMAC_KEY).update(norm).digest('hex');
}

export function normalizeAadhaar(aadhaar) {
  if (!aadhaar) return '';
  return String(aadhaar).replace(/\D/g, '');
}

export function maskAadhaar(aadhaarOrLast4) {
  const digits = normalizeAadhaar(aadhaarOrLast4);
  if (!digits || digits.length < 4) return 'XXXX XXXX XXXX';
  return `XXXX XXXX ${digits.slice(-4)}`;
}
