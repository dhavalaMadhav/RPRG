import pino from 'pino';

const REDACT_PATHS = [
  'req.headers.authorization',
  'req.headers.cookie',
  'req.headers["x-csrf-token"]',
  '*.password',
  '*.currentPassword',
  '*.newPassword',
  '*.token',
  '*.refreshToken',
  '*.accessToken',
  '*.pan',
  '*.panNumber',
  '*.aadhaar',
  '*.aadhaarNumber',
  '*.mfaCode',
  '*.mfaSecret',
  '*.recoveryCode',
  '*.MONGODB_URI',
];

let loggerInstance = null;

export function getLogger() {
  if (!loggerInstance) {
    loggerInstance = pino({
      level: process.env.LOG_LEVEL || (process.env.NODE_ENV === 'test' ? 'silent' : 'info'),
      redact: {
        paths: REDACT_PATHS,
        censor: '[REDACTED]',
      },
      base: {
        service: 'rprg-portal-api',
      },
      timestamp: pino.stdTimeFunctions.isoTime,
    });
  }
  return loggerInstance;
}
