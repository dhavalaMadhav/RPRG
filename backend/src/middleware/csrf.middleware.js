import { ForbiddenError } from '../utils/errors.js';

const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);

/**
 * Validates CSRF protection for cookie-authenticated state-changing requests.
 * Requests authenticated purely via Authorization Bearer header (e.g. non-browser API clients)
 * or explicit public pre-auth endpoints are handled safely.
 */
export function csrfProtection(req, res, next) {
  if (SAFE_METHODS.has(req.method)) {
    return next();
  }

  // If request uses cookie auth (rprg_access or rprg_refresh), enforce matching X-CSRF-Token header
  const hasAuthCookie = Boolean(req.cookies?.rprg_access || req.cookies?.rprg_refresh);
  if (!hasAuthCookie) {
    return next();
  }

  const cookieToken = req.cookies?.rprg_csrf;
  const headerToken = req.headers['x-csrf-token'];

  if (!cookieToken || !headerToken || cookieToken !== headerToken) {
    return next(new ForbiddenError('Invalid or missing CSRF token.', 'CSRF_VALIDATION_FAILED'));
  }

  return next();
}
