import { sql } from 'kysely';
import type { Db } from '../db.js';

export interface PhraseValues {
  type: 'phrase' | 'quote';
  author: string;
  phrase: string;
  interpretation: string;
  phrase_key: string;
}

function withStats(db: Db, userId: number) {
  return db
    .selectFrom('phrases as p')
    .leftJoin('user_entry_stats as s', (join) =>
      join.onRef('s.phrase_id', '=', 'p.id').on('s.user_id', '=', userId),
    )
    .select((eb) => [
      'p.id',
      'p.type',
      'p.author',
      'p.phrase',
      'p.interpretation',
      'p.unverified_author',
      eb.fn.coalesce('s.starred', eb.lit(false)).as('starred'),
    ]);
}

export type PhraseRow = Awaited<ReturnType<typeof listPhrases>>[number];

export function listPhrases(db: Db, userId: number) {
  return withStats(db, userId).orderBy('p.id').execute();
}

export function findPhrase(db: Db, userId: number, id: number) {
  return withStats(db, userId).where('p.id', '=', id).executeTakeFirst();
}

export async function findPhraseIdByKey(db: Db, key: string): Promise<number | undefined> {
  const row = await db
    .selectFrom('phrases')
    .select('id')
    .where('phrase_key', '=', key)
    .executeTakeFirst();
  return row?.id;
}

export async function insertPhrase(
  db: Db,
  values: PhraseValues & { unverified_author: boolean },
): Promise<number> {
  const row = await db
    .insertInto('phrases')
    .values(values)
    .returning('id')
    .executeTakeFirstOrThrow();
  return row.id;
}

/** False when there is no such phrase. A new author is no longer unverified. */
export async function updatePhrase(db: Db, id: number, values: PhraseValues): Promise<boolean> {
  const row = await db
    .updateTable('phrases')
    .set({
      ...values,
      // The right-hand side still sees the old author.
      unverified_author: sql<boolean>`unverified_author AND author = ${values.author}`,
    })
    .where('id', '=', id)
    .returning('id')
    .executeTakeFirst();
  return row !== undefined;
}

export async function clearUnverifiedAuthor(db: Db, id: number): Promise<boolean> {
  const row = await db
    .updateTable('phrases')
    .set({ unverified_author: false })
    .where('id', '=', id)
    .returning('id')
    .executeTakeFirst();
  return row !== undefined;
}
