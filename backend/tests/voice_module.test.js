import { PassThrough } from 'stream';
import http from 'http';
import { describe, it, expect, beforeEach } from 'vitest';
import { loadEnv } from '../src/config/env.js';
import { createApp } from '../src/app.js';
import {
  mapGeminiError,
  pcmToWavBuffer,
  prepareDocumentPayload,
  splitTextIntoChunks,
} from '../src/services/gemini.service.js';
import {
  createLiveWsTicket,
  verifyLiveWsTicket,
} from '../src/services/voiceLive.service.js';

function dispatchExpress(app, { method = 'GET', url = '/', headers = {} }) {
  return new Promise((resolve) => {
    const socket = new PassThrough();
    socket.remoteAddress = '127.0.0.1';

    const req = new http.IncomingMessage(socket);
    req.method = method;
    req.url = url;
    req.headers = Object.fromEntries(
      Object.entries(headers).map(([k, v]) => [k.toLowerCase(), v])
    );

    const res = new http.ServerResponse(req);
    const chunks = [];
    const origWrite = res.write.bind(res);
    const origEnd = res.end.bind(res);

    res.write = (chunk, ...args) => {
      if (chunk) chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
      return origWrite(chunk, ...args);
    };
    res.end = (chunk, ...args) => {
      if (chunk) chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
      const result = origEnd(chunk, ...args);
      const rawHeaders = {};
      for (const [k, v] of Object.entries(res.getHeaders())) {
        rawHeaders[k.toLowerCase()] = v;
      }
      resolve({
        status: res.statusCode,
        headers: rawHeaders,
        body: Buffer.concat(chunks).toString('utf8'),
      });
      return result;
    };

    app(req, res);
  });
}

describe('Voice Module Backend Services & Security', () => {
  beforeEach(() => {
    loadEnv({
      NODE_ENV: 'test',
      PORT: '5000',
      MONGODB_URI: 'mongodb://127.0.0.1:27017/rprg_test',
      APP_ORIGIN: 'http://localhost:5173',
      JWT_ACCESS_SECRET: 'a'.repeat(40),
      JWT_REFRESH_SECRET: 'b'.repeat(40),
      FIELD_ENCRYPTION_KEY: 'c'.repeat(40),
      PAN_SEARCH_HMAC_KEY: 'd'.repeat(40),
      MFA_ENCRYPTION_KEY: 'e'.repeat(40),
      LOG_LEVEL: 'silent',
    });
  });

  it('wraps raw 16-bit PCM into valid RIFF WAVE container', () => {
    const pcm = Buffer.alloc(4800, 0x11);
    const wav = pcmToWavBuffer(pcm, 24000, 1, 16);
    expect(wav.length).toBe(44 + pcm.length);
    expect(wav.subarray(0, 4).toString('ascii')).toBe('RIFF');
    expect(wav.subarray(8, 12).toString('ascii')).toBe('WAVE');
    expect(wav.readUInt32LE(24)).toBe(24000);
    expect(wav.readUInt32LE(40)).toBe(pcm.length);
  });

  it('splits lengthy legal document text progressively into bounded paragraph/sentence chunks', () => {
    const paraA = 'This Sale Deed executed on 12th March 2024 establishes absolute title over Survey No. 412/A. '.repeat(12);
    const paraB = 'Encumbrance Certificate verification confirms zero prior mortgages registered against this parcel. '.repeat(12);
    const chunks = splitTextIntoChunks(`${paraA}\n\n${paraB}`, 600);
    expect(chunks.length).toBeGreaterThanOrEqual(4);
    for (const chunk of chunks) {
      expect(chunk.length).toBeLessThanOrEqual(620);
      expect(chunk.length).toBeGreaterThan(0);
    }
  });

  it('rejects unsupported file formats cleanly via magic-byte / extension validation', async () => {
    await expect(
      prepareDocumentPayload({
        buffer: Buffer.from('#!/bin/sh\necho bad'),
        declaredMimeType: 'application/x-sh',
        originalFileName: 'script.sh',
      })
    ).rejects.toThrow(/Unsupported/i);
  });

  it('accepts plain UTF-8 text documents with untrusted-data framing ready for Gemini', async () => {
    const result = await prepareDocumentPayload({
      buffer: Buffer.from('Title Deed No. 1290/2023\nOwner: K. Ramesh'),
      declaredMimeType: 'text/plain',
      originalFileName: 'deed-notes.txt',
    });
    expect(result.kind).toBe('text');
    expect(result.text).toContain('Title Deed No. 1290/2023');
  });

  it('maps Gemini 429 quota exhaustion and auth errors to safe user messages without leaking secrets', () => {
    const quotaErr = mapGeminiError({ status: 429, message: 'RESOURCE_EXHAUSTED: quota exceeded for AIzaSySECRET' });
    expect(quotaErr.statusCode).toBe(429);
    expect(quotaErr.code).toBe('GEMINI_RATE_LIMIT');
    expect(quotaErr.message).not.toContain('AIzaSySECRET');

    const authErr = mapGeminiError({ status: 403, message: 'API_KEY_INVALID' });
    expect(authErr.statusCode).toBe(503);
    expect(authErr.code).toBe('GEMINI_AUTH_ERROR');
  });

  it('issues single-use signed WebSocket tickets and rejects tampered or replayed tickets', () => {
    const ticket = createLiveWsTicket({
      userId: '507f1f77bcf86cd799439011',
      sessionId: '507f1f77bcf86cd799439012',
      voiceSessionId: '507f1f77bcf86cd799439013',
    });

    const first = verifyLiveWsTicket(ticket);
    expect(first).not.toBeNull();
    expect(first.sub).toBe('507f1f77bcf86cd799439011');

    // Replay must fail
    expect(verifyLiveWsTicket(ticket)).toBeNull();

    // Tampered signature must fail
    expect(verifyLiveWsTicket(`${ticket.slice(0, -3)}xxx`)).toBeNull();
  });

  it('requires authentication on Voice Module endpoints and allows blob: in CSP for PDF preview', async () => {
    const app = createApp();
    const unauthSessions = await dispatchExpress(app, {
      method: 'GET',
      url: '/api/v1/voice/sessions',
      headers: { origin: 'http://localhost:5173' },
    });
    expect(unauthSessions.status).toBe(401);

    const csp = String(unauthSessions.headers['content-security-policy'] || '');
    expect(csp).toContain('media-src');
    expect(csp).toContain('blob:');
  });
});
