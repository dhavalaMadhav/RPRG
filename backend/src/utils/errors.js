export class AppError extends Error {
  constructor(statusCode, code, message, details = [], extra = {}) {
    super(message);
    this.statusCode = statusCode;
    this.code = code;
    this.details = details;
    this.extra = extra;
    this.isOperational = true;
  }
}

export class ValidationError extends AppError {
  constructor(message = 'Please review the submitted information.', details = []) {
    super(422, 'VALIDATION_ERROR', message, details);
  }
}

export class BadRequestError extends AppError {
  constructor(message = 'Invalid request.', details = []) {
    super(400, 'BAD_REQUEST', message, details);
  }
}

export class AuthenticationError extends AppError {
  constructor(message = 'Authentication required.', code = 'UNAUTHENTICATED') {
    super(401, code, message);
  }
}

export class ForbiddenError extends AppError {
  constructor(message = 'You do not have permission to perform this action.', code = 'FORBIDDEN') {
    super(403, code, message);
  }
}

export class NotFoundError extends AppError {
  constructor(message = 'The requested record was not found.') {
    super(404, 'NOT_FOUND', message);
  }
}

export class ConflictError extends AppError {
  constructor(
    message = 'This record has been modified by another user.',
    code = 'CONFLICT',
    extra = {}
  ) {
    super(409, code, message, [], extra);
  }
}

export class PayloadTooLargeError extends AppError {
  constructor(message = 'Uploaded file exceeds the allowed size limit.') {
    super(413, 'PAYLOAD_TOO_LARGE', message);
  }
}

export class RateLimitError extends AppError {
  constructor(message = 'Too many requests. Please try again later.') {
    super(429, 'RATE_LIMITED', message);
  }
}

export class ServiceUnavailableError extends AppError {
  constructor(message = 'Required service is currently unavailable.', code = 'SERVICE_UNAVAILABLE') {
    super(503, code, message);
  }
}
