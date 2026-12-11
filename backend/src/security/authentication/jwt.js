import crypto from 'crypto';
import jwt from 'jsonwebtoken';
import { getEnv } from '../../config/env.js';

export function signAccessToken(payload) {
  const env = getEnv();
  return jwt.sign({ ...payload, typ: 'access' }, env.JWT_ACCESS_SECRET, {
    expiresIn: env.JWT_ACCESS_EXPIRES_IN,
    issuer: 'rprg-portal-atfms',
  });
}

export function verifyAccessToken(token) {
  const env = getEnv();
  const decoded = jwt.verify(token, env.JWT_ACCESS_SECRET, {
    issuer: 'rprg-portal-atfms',
  });
  if (decoded.typ !== 'access') {
    throw new Error('Invalid token type');
  }
  return decoded;
}

export function signMfaChallengeToken(payload) {
  const env = getEnv();
  return jwt.sign({ ...payload, typ: 'mfa_challenge' }, env.JWT_ACCESS_SECRET, {
    expiresIn: '10m',
    issuer: 'rprg-portal-atfms',
  });
}

export function verifyMfaChallengeToken(token) {
  const env = getEnv();
  const decoded = jwt.verify(token, env.JWT_ACCESS_SECRET, {
    issuer: 'rprg-portal-atfms',
  });
  if (decoded.typ !== 'mfa_challenge') {
    throw new Error('Invalid challenge token type');
  }
  return decoded;
}

export function generateRefreshToken() {
  return crypto.randomBytes(48).toString('base64url');
}

export function hashToken(token) {
  return crypto.createHash('sha256').update(String(token), 'utf8').digest('hex');
}

export function generateCsrfToken() {
  return crypto.randomBytes(24).toString('hex');
}
