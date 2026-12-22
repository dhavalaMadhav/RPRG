import rateLimit from 'express-rate-limit';

const isTest = () => process.env.NODE_ENV === 'test';

function createLimiter({ windowMs, max, message, skipInTest = true }) {
  return rateLimit({
    windowMs,
    max,
    standardHeaders: true,
    legacyHeaders: false,
    skip: () => skipInTest && isTest(),
    handler: (req, res) => {
      res.status(429).json({
        success: false,
        error: {
          code: 'RATE_LIMITED',
          message,
          details: [],
        },
        requestId: req.requestId,
      });
    },
  });
}

export const authRateLimiter = createLimiter({
  windowMs: 15 * 60 * 1000,
  max: 25,
  message: 'Too many authentication attempts. Please try again in 15 minutes.',
  skipInTest: false,
});

export const mfaRateLimiter = createLimiter({
  windowMs: 10 * 60 * 1000,
  max: 15,
  message: 'Too many MFA verification attempts. Please wait and try again.',
  skipInTest: false,
});

export const revealRateLimiter = createLimiter({
  windowMs: 15 * 60 * 1000,
  max: 30,
  message: 'Too many sensitive reveal requests. Please wait before trying again.',
});

export const apiRateLimiter = createLimiter({
  windowMs: 1 * 60 * 1000,
  max: 300,
  message: 'Too many API requests. Please slow down.',
});

export const aiRateLimiter = createLimiter({
  windowMs: 5 * 60 * 1000,
  max: 90,
  message: 'Too many AI processing requests. Please wait a moment before trying again.',
});
