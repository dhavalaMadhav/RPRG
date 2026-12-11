import express from 'express';
import helmet from 'helmet';
import cors from 'cors';
import cookieParser from 'cookie-parser';
import pinoHttp from 'pino-http';
import swaggerUi from 'swagger-ui-express';
import { getEnv } from './config/env.js';
import { getLogger } from './config/logger.js';
import { openApiSpec } from './config/openapi.js';
import { isDatabaseReady } from './database/connection.js';
import { requestIdMiddleware } from './middleware/requestId.middleware.js';
import { sanitizeNoSqlMiddleware } from './middleware/validate.middleware.js';
import { csrfProtection } from './middleware/csrf.middleware.js';
import { apiRateLimiter } from './middleware/rateLimit.middleware.js';
import { errorHandler, notFoundHandler } from './middleware/error.middleware.js';

import authRoutes from './routes/auth.routes.js';
import propertiesRoutes from './routes/properties.routes.js';
import proposalsRoutes from './routes/proposals.routes.js';
import partiesKycRoutes from './routes/partiesKyc.routes.js';
import uploadsMediaRoutes from './routes/uploadsMedia.routes.js';
import searchDashboardRoutes from './routes/searchDashboard.routes.js';
import reportsRoutes from './routes/reports.routes.js';
import adminRoutes from './routes/admin.routes.js';
import settingsRoutes from './routes/settings.routes.js';

export function createApp() {
  const env = getEnv();
  const logger = getLogger();
  const app = express();

  app.set('trust proxy', 1);
  app.use(requestIdMiddleware);

  const allowedOrigins = env.APP_ORIGIN.split(',')
    .map((o) => o.trim().replace(/\/+$/, ''))
    .filter(Boolean);

  app.use(
    helmet({
      contentSecurityPolicy: {
        directives: {
          defaultSrc: ["'self'"],
          scriptSrc: ["'self'", 'https://maps.googleapis.com'],
          styleSrc: ["'self'", "'unsafe-inline'", 'https://fonts.googleapis.com'],
          fontSrc: ["'self'", 'https://fonts.gstatic.com', 'data:'],
          imgSrc: ["'self'", 'data:', 'blob:', 'https://maps.gstatic.com', 'https://maps.googleapis.com'],
          connectSrc: ["'self'", ...allowedOrigins, 'https://maps.googleapis.com'],
        },
      },
      crossOriginResourcePolicy: { policy: 'cross-origin' },
    })
  );

  app.use(
    cors({
      origin: allowedOrigins,
      credentials: true,
      methods: ['GET', 'POST', 'PATCH', 'PUT', 'DELETE', 'OPTIONS'],
      allowedHeaders: ['Content-Type', 'Authorization', 'X-CSRF-Token', 'X-Request-Id', 'X-Part-Number'],
    })
  );

  app.use(cookieParser());

  // Keep raw upload endpoint before express.json
  app.use('/api/v1', (req, res, next) => {
    if (req.path.match(/^\/uploads\/[^/]+\/parts$/)) {
      return next();
    }
    return express.json({ limit: '2mb' })(req, res, next);
  });

  app.use(
    pinoHttp({
      logger,
      genReqId: (req) => req.requestId,
      autoLogging: env.NODE_ENV !== 'test',
    })
  );

  app.use(sanitizeNoSqlMiddleware);
  app.use('/api/v1', apiRateLimiter);

  // Enforce CSRF on cookie-authenticated state changes except initial auth/refresh endpoints
  const csrfExemptPaths = new Set([
    '/auth/login',
    '/auth/mfa/setup',
    '/auth/mfa/verify',
    '/auth/mfa/recovery',
    '/auth/forgot-password',
    '/auth/reset-password',
    '/auth/refresh',
  ]);

  app.use('/api/v1', (req, res, next) => {
    if (csrfExemptPaths.has(req.path)) return next();
    return csrfProtection(req, res, next);
  });

  // Health & readiness probes
  app.get('/api/health', (req, res) => {
    res.json({
      success: true,
      data: {
        status: 'ok',
        service: 'rprg-portal-api',
        timestamp: new Date().toISOString(),
      },
    });
  });

  app.get('/api/ready', (req, res) => {
    const dbReady = isDatabaseReady();
    if (!dbReady) {
      return res.status(503).json({
        success: false,
        error: { code: 'DB_NOT_READY', message: 'Database connection is not ready.' },
      });
    }
    return res.json({
      success: true,
      data: { status: 'ready', database: 'connected' },
    });
  });

  if (env.NODE_ENV !== 'production') {
    app.get('/api/docs.json', (req, res) => res.json(openApiSpec));
    app.use('/api/docs', swaggerUi.serve, swaggerUi.setup(openApiSpec));
  }

  app.use('/api/v1/auth', authRoutes);
  app.use('/api/v1/properties', propertiesRoutes);
  app.use('/api/v1/proposals', proposalsRoutes);
  app.use('/api/v1', partiesKycRoutes);
  app.use('/api/v1', uploadsMediaRoutes);
  app.use('/api/v1', searchDashboardRoutes);
  app.use('/api/v1', reportsRoutes);
  app.use('/api/v1', adminRoutes);
  app.use('/api/v1', settingsRoutes);

  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}
