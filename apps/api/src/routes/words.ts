import { starSchema, wordInputSchema } from '@whetstone/shared';
import { Router } from 'express';
import type { Db } from '../db.js';
import { currentUser } from '../http/session.js';
import { entryId, parseBody } from '../http/validate.js';
import { addWord, editWord, listWords, starWord } from '../services/words.js';

export function wordRoutes(db: Db): Router {
  const router = Router();

  router.get('/', async (_req, res) => {
    res.json(await listWords(db, currentUser(res).id));
  });
  router.post('/', async (req, res) => {
    const word = parseBody(wordInputSchema, req);
    res.status(201).json(await addWord(db, currentUser(res).id, word));
  });
  router.put('/:id', async (req, res) => {
    const id = entryId(req);
    const word = parseBody(wordInputSchema, req);
    res.json(await editWord(db, currentUser(res).id, id, word));
  });
  router.put('/:id/star', async (req, res) => {
    const id = entryId(req);
    const { starred } = parseBody(starSchema, req);
    await starWord(db, currentUser(res).id, id, starred);
    res.status(204).end();
  });

  return router;
}
