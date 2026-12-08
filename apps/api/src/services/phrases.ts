import { matchKey, type CleanPhrase, type Phrase, type PhraseEdit } from '@whetstone/shared';
import type { Db } from '../db.js';
import { HttpError, notFound } from '../http/errors.js';
import * as queries from '../queries/phrases.js';
import { setPhraseStar } from '../queries/stats.js';
import { isDuplicate, isMissingReference } from './database-errors.js';

function toPhrase({ unverified_author, ...row }: queries.PhraseRow): Phrase {
  return { ...row, unverifiedAuthor: unverified_author };
}

function toValues({ type, author, phrase, interpretation }: PhraseEdit): queries.PhraseValues {
  return { type, author, phrase, interpretation, phrase_key: matchKey(phrase) };
}

async function rejectDuplicate<T>(db: Db, key: string, write: () => Promise<T>): Promise<T> {
  try {
    return await write();
  } catch (error) {
    if (!isDuplicate(error)) throw error;
    throw new HttpError(409, 'Already in the list', {
      id: await queries.findPhraseIdByKey(db, key),
    });
  }
}

export async function listPhrases(db: Db, userId: number): Promise<Phrase[]> {
  return (await queries.listPhrases(db, userId)).map(toPhrase);
}

export async function getPhrase(db: Db, userId: number, id: number): Promise<Phrase> {
  const row = await queries.findPhrase(db, userId, id);
  if (!row) throw notFound();
  return toPhrase(row);
}

export async function addPhrase(db: Db, userId: number, input: CleanPhrase): Promise<Phrase> {
  const values = { ...toValues(input), unverified_author: input.unverifiedAuthor };
  const id = await rejectDuplicate(db, values.phrase_key, () => queries.insertPhrase(db, values));
  return getPhrase(db, userId, id);
}

export async function editPhrase(db: Db, userId: number, id: number, input: PhraseEdit) {
  const values = toValues(input);
  const found = await rejectDuplicate(db, values.phrase_key, () =>
    queries.updatePhrase(db, id, values),
  );
  if (!found) throw notFound();
  return getPhrase(db, userId, id);
}

export async function confirmAuthor(db: Db, userId: number, id: number): Promise<Phrase> {
  if (!(await queries.clearUnverifiedAuthor(db, id))) throw notFound();
  return getPhrase(db, userId, id);
}

export async function starPhrase(db: Db, userId: number, id: number, starred: boolean) {
  try {
    await setPhraseStar(db, userId, id, starred);
  } catch (error) {
    throw isMissingReference(error) ? notFound() : error;
  }
}
