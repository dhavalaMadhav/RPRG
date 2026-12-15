import { PassThrough } from 'stream';
import http from 'http';
import { describe, it, expect } from 'vitest';
import { loadEnv, parseAllowedOrigins } from '../src/config/env.js';
import { createApp } from '../src/app.js';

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

describe('Production Env, CORS & CSP Configuration', () => {
  it('parses APP_ORIGIN with whitespace/trailing slashes and rejects empty, wildcard, or localhost in production', () => {
    expect(
      parseAllowedOrigins(' https://rprg-workspace.vercel.app/ , https://admin.rprg.in ', 'production')
    ).toEqual(['https://rprg-workspace.vercel.app', 'https://admin.rprg.in']);

    expect(() => parseAllowedOrigins('', 'production')).toThrow(/APP_ORIGIN is required/i);
    expect(() => parseAllowedOrigins('*', 'production')).toThrow(/wildcard/i);
    expect(() => parseAllowedOrigins('http://localhost:5173', 'production')).toThrow(/localhost/i);

    expect(parseAllowedOrigins('', 'development')).toEqual(['http://localhost:5173']);
  });

  it('sets CORS headers on preflight, 401, and 404 responses and excludes localhost from production CSP', async () => {
    loadEnv({
      NODE_ENV: 'production',
      PORT: '5000',
      MONGODB_URI: 'mongodb+srv://user:pass@cluster.example.net/rprg',
      APP_ORIGIN: 'https://rprg-workspace.vercel.app/',
      JWT_ACCESS_SECRET: 'a'.repeat(40),
      JWT_REFRESH_SECRET: 'b'.repeat(40),
      FIELD_ENCRYPTION_KEY: 'c'.repeat(40),
      PAN_SEARCH_HMAC_KEY: 'd'.repeat(40),
      MFA_ENCRYPTION_KEY: 'e'.repeat(40),
      LOG_LEVEL: 'silent',
    });

    const app = createApp();

    const preflight = await dispatchExpress(app, {
      method: 'OPTIONS',
      url: '/api/v1/auth/login',
      headers: {
        origin: 'https://rprg-workspace.vercel.app',
        'access-control-request-method': 'POST',
      },
    });
    expect(preflight.status).toBe(204);
    expect(preflight.headers['access-control-allow-origin']).toBe('https://rprg-workspace.vercel.app');
    expect(preflight.headers['access-control-allow-credentials']).toBe('true');

    const unauthMe = await dispatchExpress(app, {
      method: 'GET',
      url: '/api/v1/auth/me',
      headers: { origin: 'https://rprg-workspace.vercel.app' },
    });
    expect(unauthMe.status).toBe(401);
    expect(unauthMe.headers['access-control-allow-origin']).toBe('https://rprg-workspace.vercel.app');
    expect(unauthMe.headers['access-control-allow-credentials']).toBe('true');
    expect(unauthMe.headers['content-security-policy']).toContain('https://rprg-workspace.vercel.app');
    expect(unauthMe.headers['content-security-policy']).not.toContain('localhost');

    const notFound = await dispatchExpress(app, {
      method: 'GET',
      url: '/api/does-not-exist',
      headers: { origin: 'https://rprg-workspace.vercel.app' },
    });
    expect(notFound.status).toBe(404);
    expect(notFound.headers['access-control-allow-origin']).toBe('https://rprg-workspace.vercel.app');

    const blocked = await dispatchExpress(app, {
      method: 'GET',
      url: '/api/v1/auth/me',
      headers: { origin: 'https://unauthorized-origin.example.com' },
    });
    expect(blocked.headers['access-control-allow-origin']).toBeUndefined();
    expect(blocked.headers['access-control-allow-credentials']).toBeUndefined();
  });
});
