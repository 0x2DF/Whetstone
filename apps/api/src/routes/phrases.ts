import { phraseEditSchema, phraseInputSchema, starSchema } from '@whetstone/shared';
import { Router } from 'express';
import type { Db } from '../db.js';
import { currentUser } from '../http/session.js';
import { entryId, parseBody } from '../http/validate.js';
import * as phrases from '../services/phrases.js';

export function phraseRoutes(db: Db): Router {
  const router = Router();

  router.get('/', async (_req, res) => {
    res.json(await phrases.listPhrases(db, currentUser(res).id));
  });
  router.post('/', async (req, res) => {
    const input = parseBody(phraseInputSchema, req);
    res.status(201).json(await phrases.addPhrase(db, currentUser(res).id, input));
  });
  router.put('/:id', async (req, res) => {
    const id = entryId(req);
    const input = parseBody(phraseEditSchema, req);
    res.json(await phrases.editPhrase(db, currentUser(res).id, id, input));
  });
  router.put('/:id/star', async (req, res) => {
    const id = entryId(req);
    const { starred } = parseBody(starSchema, req);
    await phrases.starPhrase(db, currentUser(res).id, id, starred);
    res.status(204).end();
  });
  router.post('/:id/confirm-author', async (req, res) => {
    res.json(await phrases.confirmAuthor(db, currentUser(res).id, entryId(req)));
  });

  return router;
}
