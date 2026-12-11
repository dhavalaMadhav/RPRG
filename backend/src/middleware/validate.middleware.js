import { ValidationError, BadRequestError } from '../utils/errors.js';

function containsMongoOperator(obj) {
  if (!obj || typeof obj !== 'object') return false;
  if (Array.isArray(obj)) {
    return obj.some(containsMongoOperator);
  }
  for (const key of Object.keys(obj)) {
    if (key.startsWith('$') || key.includes('.')) {
      return true;
    }
    if (containsMongoOperator(obj[key])) {
      return true;
    }
  }
  return false;
}

export function sanitizeNoSqlMiddleware(req, res, next) {
  if (
    containsMongoOperator(req.body) ||
    containsMongoOperator(req.query) ||
    containsMongoOperator(req.params)
  ) {
    return next(new BadRequestError('Invalid operator characters in request payload.'));
  }
  return next();
}

export function validateRequest({ body, query, params } = {}) {
  return (req, res, next) => {
    try {
      if (params) {
        req.params = params.parse(req.params);
      }
      if (query) {
        req.query = query.parse(req.query);
      }
      if (body) {
        req.body = body.parse(req.body);
      }
      return next();
    } catch (err) {
      if (err?.issues) {
        const details = err.issues.map((i) => ({
          path: i.path.join('.'),
          message: i.message,
        }));
        return next(new ValidationError('Please review the submitted information.', details));
      }
      return next(err);
    }
  };
}
