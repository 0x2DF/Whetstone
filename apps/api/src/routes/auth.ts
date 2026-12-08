import { loginSchema } from '@whetstone/shared';
import { Router } from 'express';
import { rateLimit } from 'express-rate-limit';
import type { Db } from '../db.js';
import { endSession, SESSION_COOKIE, startSession } from '../http/session.js';
import { parseBody } from '../http/validate.js';
import { describeUser, signIn } from '../services/auth.js';

export function authRoutes(db: Db): Router {
  const router = Router();

  // Per email, because behind Docker many devices can seem to share one address.
  const limit = rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: 10,
    skipSuccessfulRequests: true,
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    keyGenerator: (req) =>
      String(req.body?.email ?? '')
        .trim()
        .toLowerCase()
        .slice(0, 320),
    message: { error: 'Too many sign-in attempts. Try again later' },
  });

  router.post('/login', limit, async (req, res) => {
    const userId = await signIn(db, parseBody(loginSchema, req));
    await startSession(req, userId);
    res.json(await describeUser(db, userId));
  });

  router.post('/logout', async (req, res) => {
    await endSession(req);
    res.clearCookie(SESSION_COOKIE).status(204).end();
  });

  return router;
}
