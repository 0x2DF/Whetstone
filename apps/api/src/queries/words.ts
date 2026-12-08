import type { Db } from '../db.js';

export interface WordValues {
  word: string;
  definition: string;
  examples: string;
  synonyms: string;
  word_key: string;
}

function withStats(db: Db, userId: number) {
  return db
    .selectFrom('words as w')
    .leftJoin('user_entry_stats as s', (join) =>
      join.onRef('s.word_id', '=', 'w.id').on('s.user_id', '=', userId),
    )
    .select((eb) => [
      'w.id',
      'w.word',
      'w.definition',
      'w.examples',
      'w.synonyms',
      eb.fn.coalesce('s.starred', eb.lit(false)).as('starred'),
      eb.fn.coalesce('s.score', eb.lit(0)).as('score'),
    ]);
}

export type WordRow = Awaited<ReturnType<typeof listWords>>[number];

export function listWords(db: Db, userId: number) {
  return withStats(db, userId).orderBy('w.id').execute();
}

export function findWord(db: Db, userId: number, id: number) {
  return withStats(db, userId).where('w.id', '=', id).executeTakeFirst();
}

export async function findWordIdByKey(db: Db, key: string): Promise<number | undefined> {
  const row = await db
    .selectFrom('words')
    .select('id')
    .where('word_key', '=', key)
    .executeTakeFirst();
  return row?.id;
}

export async function insertWord(db: Db, values: WordValues): Promise<number> {
  const row = await db.insertInto('words').values(values).returning('id').executeTakeFirstOrThrow();
  return row.id;
}

/** False when there is no such word. */
export async function updateWord(db: Db, id: number, values: WordValues): Promise<boolean> {
  const row = await db
    .updateTable('words')
    .set(values)
    .where('id', '=', id)
    .returning('id')
    .executeTakeFirst();
  return row !== undefined;
}
