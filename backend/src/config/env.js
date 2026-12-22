import dotenv from 'dotenv';
import path from 'path';
import { fileURLToPath } from 'url';
import { z } from 'zod';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: path.resolve(__dirname, '../../.env') });

const hexOrBase64Key = (name) =>
  z
    .string()
    .min(32, `${name} must be at least 32 characters`)
    .refine((val) => !val.includes('<') && !val.includes('changeme'), {
      message: `${name} cannot contain placeholder text`,
    });

export function parseAllowedOrigins(rawOrigin, nodeEnv = 'development') {
  const trimmed = String(rawOrigin || '').trim();
  if (!trimmed) {
    if (nodeEnv === 'production') {
      throw new Error(
        'Configuration error: APP_ORIGIN is required in production (e.g. APP_ORIGIN=https://rprg-workspace.vercel.app).'
      );
    }
    return ['http://localhost:5173'];
  }

  const origins = [];
  for (const entry of trimmed.split(',')) {
    const cleaned = entry.trim().replace(/\/+$/, '');
    if (!cleaned) continue;
    if (cleaned === '*') {
      throw new Error('Security configuration error: APP_ORIGIN must not contain wildcard "*".');
    }

    let parsed;
    try {
      parsed = new URL(cleaned);
    } catch {
      throw new Error(`Invalid APP_ORIGIN URL: "${cleaned}"`);
    }

    if (
      nodeEnv === 'production' &&
      ['localhost', '127.0.0.1', '0.0.0.0'].includes(parsed.hostname.toLowerCase())
    ) {
      throw new Error(
        `Configuration error: APP_ORIGIN must not reference localhost (${parsed.origin}) in production.`
      );
    }

    if (!origins.includes(parsed.origin)) {
      origins.push(parsed.origin);
    }
  }

  if (origins.length === 0) {
    throw new Error('Configuration error: APP_ORIGIN must contain at least one valid origin.');
  }

  return origins;
}

const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().positive().default(5000),

  MONGODB_URI: z.string().min(1, 'MONGODB_URI is required'),
  MONGODB_DB_NAME: z.string().min(1).default('rprg_portal'),

  APP_ORIGIN: z.string().optional().default(''),

  JWT_ACCESS_SECRET: hexOrBase64Key('JWT_ACCESS_SECRET'),
  JWT_REFRESH_SECRET: hexOrBase64Key('JWT_REFRESH_SECRET'),
  JWT_ACCESS_EXPIRES_IN: z.string().default('15m'),
  JWT_REFRESH_EXPIRES_IN: z.string().default('7d'),

  FIELD_ENCRYPTION_KEY: hexOrBase64Key('FIELD_ENCRYPTION_KEY'),
  PAN_SEARCH_HMAC_KEY: hexOrBase64Key('PAN_SEARCH_HMAC_KEY'),
  MFA_ENCRYPTION_KEY: hexOrBase64Key('MFA_ENCRYPTION_KEY'),

  STORAGE_DRIVER: z.enum(['local', 's3']).default('local'),
  LOCAL_STORAGE_PATH: z.string().default('./private-uploads'),

  AWS_REGION: z.string().default('ap-south-1'),
  AWS_S3_BUCKET: z.string().optional().default(''),
  AWS_KMS_KEY_ID: z.string().optional().default(''),

  CLAMAV_HOST: z.string().default('localhost'),
  CLAMAV_PORT: z.coerce.number().int().positive().default(3310),
  CLAMAV_ENABLED: z
    .string()
    .optional()
    .transform((v) => v !== 'false')
    .default('true'),

  PUPPETEER_EXECUTABLE_PATH: z.string().optional().default(''),

  ALLOW_FULL_AADHAAR_STORAGE: z
    .string()
    .optional()
    .transform((v) => v === 'true')
    .default('false'),
  MAX_IMAGE_SIZE_MB: z.coerce.number().positive().default(20),
  MAX_DOCUMENT_SIZE_MB: z.coerce.number().positive().default(25),
  MAX_VIDEO_SIZE_MB: z.coerce.number().positive().default(500),

  SMTP_HOST: z.string().optional().default(''),
  SMTP_PORT: z.coerce.number().int().positive().optional().default(587),
  SMTP_USER: z.string().optional().default(''),
  SMTP_PASSWORD: z.string().optional().default(''),
  SMTP_FROM: z.string().optional().default(''),

  SUPPORT_EMAIL: z.string().optional().default(''),
  SUPPORT_PHONE: z.string().optional().default(''),

  LOG_LEVEL: z.enum(['fatal', 'error', 'warn', 'info', 'debug', 'trace', 'silent']).default('info'),
  APP_TIMEZONE: z.string().default('Asia/Kolkata'),
  APP_CURRENCY: z.string().default('INR'),

  GEMINI_API_KEY: z.string().trim().optional().default(''),
  GEMINI_TEXT_MODEL: z.string().trim().min(1).optional().default('gemini-helium'),
  GEMINI_STT_MODEL: z.string().trim().min(1).optional().default('gemini-transcribe-live-1'),
  GEMINI_TTS_MODEL: z.string().trim().min(1).optional().default('gemini-3.8-flash-lite-tts'),
});

let cachedEnv = null;

export function loadEnv(overrides = {}) {
  const source = { ...process.env, ...overrides };
  const parsed = envSchema.safeParse(source);

  if (!parsed.success) {
    const issues = parsed.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`).join('; ');
    throw new Error(`Invalid environment configuration: ${issues}`);
  }

  const data = parsed.data;

  // Enforce distinct secrets for independent security domains
  const uniqueSecrets = new Set([
    data.JWT_ACCESS_SECRET,
    data.JWT_REFRESH_SECRET,
    data.FIELD_ENCRYPTION_KEY,
    data.PAN_SEARCH_HMAC_KEY,
    data.MFA_ENCRYPTION_KEY,
  ]);
  if (uniqueSecrets.size < 5) {
    throw new Error(
      'Security configuration error: JWT_ACCESS_SECRET, JWT_REFRESH_SECRET, FIELD_ENCRYPTION_KEY, PAN_SEARCH_HMAC_KEY, and MFA_ENCRYPTION_KEY must all be distinct values.'
    );
  }

  const allowedOrigins = parseAllowedOrigins(data.APP_ORIGIN, data.NODE_ENV);
  data.ALLOWED_ORIGINS = allowedOrigins;
  data.APP_ORIGIN = allowedOrigins.join(',');

  if (data.NODE_ENV === 'production') {
    if (data.MONGODB_URI.includes('<db_password>')) {
      throw new Error('MONGODB_URI must not contain literal <db_password> placeholder in production.');
    }
    if (data.STORAGE_DRIVER === 's3' && !data.AWS_S3_BUCKET) {
      throw new Error('AWS_S3_BUCKET is required when STORAGE_DRIVER=s3.');
    }
  }

  cachedEnv = data;
  return data;
}

export function getEnv() {
  if (!cachedEnv) {
    return loadEnv();
  }
  return cachedEnv;
}
