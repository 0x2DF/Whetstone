import { Router } from 'express';
import type { Db } from '../db.js';
import { currentUser } from '../http/session.js';
import { describeUser } from '../services/auth.js';

export function meRoutes(db: Db): Router {
  const router = Router();
  router.get('/', async (_req, res) => {
    res.json(await describeUser(db, currentUser(res).id));
  });
  return router;
}
