import { sql } from 'kysely';
import type { Db } from '../db.js';

/** A weighted random draw: a word with score s has weight 1 / (1 + s). */
export async function drawWordId(db: Db, userId: number): Promise<number | undefined> {
  const result = await sql<{ id: number }>`
    SELECT w.id
    FROM words w
    LEFT JOIN user_entry_stats s ON s.word_id = w.id AND s.user_id = ${userId}
    ORDER BY -ln(1.0 - random()) * (1 + COALESCE(s.score, 0))
    LIMIT 1
  `.execute(db);
  return result.rows[0]?.id;
}

export function findAnswer(db: Db, wordId: number) {
  return db
    .selectFrom('words')
    .select(['word', 'word_key'])
    .where('id', '=', wordId)
    .executeTakeFirst();
}
