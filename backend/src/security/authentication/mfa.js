import crypto from 'crypto';
import { authenticator } from 'otplib';
import QRCode from 'qrcode';
import { getEnv } from '../../config/env.js';
import { encryptSensitiveField, decryptSensitiveField } from '../encryption/fieldCrypto.js';
import { hashPassword, verifyPassword } from './password.js';

authenticator.options = {
  window: 1,
};

export function generateTotpSecret() {
  return authenticator.generateSecret(20);
}

export async function generateMfaQrDataUrl({ email, secret }) {
  const otpauth = authenticator.keyuri(email, 'RPRG Portal ATFMS', secret);
  const qrDataUrl = await QRCode.toDataURL(otpauth, {
    margin: 2,
    width: 220,
  });
  return { otpauth, qrDataUrl };
}

export function verifyTotpCode({ secret, code }) {
  if (!secret || !code) return false;
  const cleaned = String(code).replace(/\s+/g, '');
  if (!/^\d{6}$/.test(cleaned)) return false;
  return authenticator.check(cleaned, secret);
}

export async function encryptMfaSecret(secret) {
  const env = getEnv();
  return encryptSensitiveField(secret, { keyOverride: env.MFA_ENCRYPTION_KEY });
}

export async function decryptMfaSecret(encrypted) {
  const env = getEnv();
  return decryptSensitiveField(encrypted, { keyOverride: env.MFA_ENCRYPTION_KEY });
}

export async function generateRecoveryCodes(count = 8) {
  const plainCodes = [];
  const hashedCodes = [];
  for (let i = 0; i < count; i++) {
    const raw = crypto.randomBytes(5).toString('hex').toUpperCase();
    const formatted = `${raw.slice(0, 5)}-${raw.slice(5)}`;
    plainCodes.push(formatted);
    const hash = await hashPassword(formatted);
    hashedCodes.push({ codeHash: hash, usedAt: null });
  }
  return { plainCodes, hashedCodes };
}

export async function consumeRecoveryCode(hashedCodes, inputCode) {
  const normalized = String(inputCode || '').trim().toUpperCase();
  for (let i = 0; i < hashedCodes.length; i++) {
    const entry = hashedCodes[i];
    if (entry.usedAt) continue;
    const ok = await verifyPassword(entry.codeHash, normalized);
    if (ok) {
      return i;
    }
  }
  return -1;
}
