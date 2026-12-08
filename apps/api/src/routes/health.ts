import { Router } from 'express';
import type { Db } from '../db.js';
import { checkHealth } from '../services/health.js';

export function healthRoutes(db: Db): Router {
  const router = Router();
  router.get('/health', async (_req, res) => {
    const health = await checkHealth(db);
    res.status(health.status === 'ok' ? 200 : 503).json(health);
  });
  return router;
}
