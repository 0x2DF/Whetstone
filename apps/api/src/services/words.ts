import { matchKey, type CleanWord, type Word } from '@whetstone/shared';
import type { Db } from '../db.js';
import { HttpError, notFound } from '../http/errors.js';
import { setWordStar } from '../queries/stats.js';
import * as queries from '../queries/words.js';
import { isDuplicate, isMissingReference } from './database-errors.js';

// Stored as text: examples one per line, synonyms separated by "; ".
function toWord(row: queries.WordRow): Word {
  return {
    ...row,
    examples: row.examples.split('\n'),
    synonyms: row.synonyms ? row.synonyms.split('; ') : [],
  };
}

function toValues(word: CleanWord): queries.WordValues {
  return {
    word: word.word,
    definition: word.definition,
    examples: word.examples.join('\n'),
    synonyms: word.synonyms.join('; '),
    word_key: matchKey(word.word),
  };
}

/** Turns a unique violation into a 409 that points at the entry already there. */
async function rejectDuplicate<T>(db: Db, key: string, write: () => Promise<T>): Promise<T> {
  try {
    return await write();
  } catch (error) {
    if (!isDuplicate(error)) throw error;
    throw new HttpError(409, 'Already in the list', { id: await queries.findWordIdByKey(db, key) });
  }
}

export async function listWords(db: Db, userId: number): Promise<Word[]> {
  return (await queries.listWords(db, userId)).map(toWord);
}

export async function getWord(db: Db, userId: number, id: number): Promise<Word> {
  const row = await queries.findWord(db, userId, id);
  if (!row) throw notFound();
  return toWord(row);
}

export async function addWord(db: Db, userId: number, word: CleanWord): Promise<Word> {
  const values = toValues(word);
  const id = await rejectDuplicate(db, values.word_key, () => queries.insertWord(db, values));
  return getWord(db, userId, id);
}

export async function editWord(db: Db, userId: number, id: number, word: CleanWord): Promise<Word> {
  const values = toValues(word);
  const found = await rejectDuplicate(db, values.word_key, () =>
    queries.updateWord(db, id, values),
  );
  if (!found) throw notFound();
  return getWord(db, userId, id);
}

export async function starWord(db: Db, userId: number, id: number, starred: boolean) {
  try {
    await setWordStar(db, userId, id, starred);
  } catch (error) {
    throw isMissingReference(error) ? notFound() : error;
  }
}
