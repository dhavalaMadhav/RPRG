import { AppError } from '../utils/errors.js';
import { getLogger } from '../config/logger.js';

export function notFoundHandler(req, res) {
  res.status(404).json({
    success: false,
    error: {
      code: 'ROUTE_NOT_FOUND',
      message: 'The requested endpoint does not exist.',
      details: [],
    },
    requestId: req.requestId,
  });
}

// eslint-disable-next-line no-unused-vars
export function errorHandler(err, req, res, next) {
  const logger = getLogger();

  if (err instanceof AppError) {
    const body = {
      success: false,
      error: {
        code: err.code,
        message: err.message,
        details: err.details || [],
      },
      requestId: req.requestId,
      ...(err.extra || {}),
    };
    return res.status(err.statusCode).json(body);
  }

  if (err?.name === 'CastError') {
    return res.status(400).json({
      success: false,
      error: {
        code: 'INVALID_IDENTIFIER',
        message: `Invalid identifier format for ${err.path || 'field'}.`,
        details: [],
      },
      requestId: req.requestId,
    });
  }

  if (err?.code === 11000) {
    return res.status(409).json({
      success: false,
      error: {
        code: 'DUPLICATE_KEY',
        message: 'A conflicting record with the same unique identifier already exists.',
        details: [],
      },
      requestId: req.requestId,
    });
  }

  if (err?.name === 'ValidationError') {
    const details = Object.values(err.errors || {}).map((e) => ({
      path: e.path,
      message: e.message,
    }));
    return res.status(422).json({
      success: false,
      error: {
        code: 'VALIDATION_ERROR',
        message: 'Data validation failed.',
        details,
      },
      requestId: req.requestId,
    });
  }

  logger.error({ err, requestId: req.requestId }, 'Unhandled server error');
  return res.status(500).json({
    success: false,
    error: {
      code: 'INTERNAL_SERVER_ERROR',
      message: 'An unexpected internal error occurred.',
      details: [],
    },
    requestId: req.requestId,
  });
}
