import type { RequestHandler } from 'express';
import { HttpError } from './errors.js';

/**
 * Browsers always send Origin on cross-site writes, so a foreign one is refused.
 * Requiring JSON also stops plain HTML forms.
 */
export function csrfProtection(appOrigins: string[]): RequestHandler {
  return (req, _res, next) => {
    if (['GET', 'HEAD', 'OPTIONS'].includes(req.method)) return next();
    const { origin } = req.headers;
    if (origin !== undefined && !appOrigins.includes(origin)) {
      throw new HttpError(403, 'Request from another site');
    }
    const hasBody =
      req.headers['transfer-encoding'] !== undefined || Number(req.headers['content-length']) > 0;
    if (hasBody && !req.is('application/json')) throw new HttpError(415, 'Send JSON');
    next();
  };
}
