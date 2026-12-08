import { checkSchema } from '@whetstone/shared';
import { Router } from 'express';
import type { Db } from '../db.js';
import { currentUser } from '../http/session.js';
import { parseBody } from '../http/validate.js';
import { checkAnswer, nextClue } from '../services/practice.js';

export function practiceRoutes(db: Db): Router {
  const router = Router();

  router.get('/next', async (_req, res) => {
    res.set('Cache-Control', 'no-store').json(await nextClue(db, currentUser(res).id));
  });
  router.post('/check', async (req, res) => {
    const check = parseBody(checkSchema, req);
    res.json(await checkAnswer(db, currentUser(res).id, check));
  });

  return router;
}
