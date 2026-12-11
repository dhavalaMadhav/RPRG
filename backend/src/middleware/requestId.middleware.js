import { v4 as uuidv4 } from 'uuid';

export function requestIdMiddleware(req, res, next) {
  const id = req.headers['x-request-id'] || uuidv4();
  req.requestId = String(id);
  res.setHeader('X-Request-Id', req.requestId);
  next();
}
