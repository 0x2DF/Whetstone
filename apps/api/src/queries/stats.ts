import { sql } from 'kysely';
import type { Db } from '../db.js';

export async function setWordStar(db: Db, userId: number, wordId: number, starred: boolean) {
  await db
    .insertInto('user_entry_stats')
    .values({ user_id: userId, word_id: wordId, starred })
    .onConflict((oc) => oc.columns(['user_id', 'word_id']).doUpdateSet({ starred }))
    .execute();
}

export async function setPhraseStar(db: Db, userId: number, phraseId: number, starred: boolean) {
  await db
    .insertInto('user_entry_stats')
    .values({ user_id: userId, phrase_id: phraseId, starred })
    .onConflict((oc) => oc.columns(['user_id', 'phrase_id']).doUpdateSet({ starred }))
    .execute();
}

/** One clamped statement, so concurrent checks cannot lose or overshoot a point. */
export async function addToWordScore(db: Db, userId: number, wordId: number, delta: 1 | -1) {
  const result = await sql<{ score: number }>`
    INSERT INTO user_entry_stats (user_id, word_id, score, last_practiced)
    VALUES (${userId}, ${wordId}, GREATEST(${delta}::int, 0), now())
    ON CONFLICT (user_id, word_id) DO UPDATE
    SET score = LEAST(GREATEST(user_entry_stats.score + ${delta}::int, 0), 100),
        last_practiced = now()
    RETURNING score
  `.execute(db);
  return result.rows[0]!.score;
}

/** The bigint cast stops an overflow error at the integer maximum. */
export async function addToTotalScore(db: Db, userId: number, delta: 1 | -1) {
  const result = await sql<{ total_score: number }>`
    INSERT INTO user_scores (user_id, total_score)
    VALUES (${userId}, GREATEST(${delta}::int, 0))
    ON CONFLICT (user_id) DO UPDATE
    SET total_score = LEAST(GREATEST(user_scores.total_score::bigint + ${delta}::int, 0), 2147483647)
    RETURNING total_score
  `.execute(db);
  return result.rows[0]!.total_score;
}

export async function findTotalScore(db: Db, userId: number): Promise<number> {
  const row = await db
    .selectFrom('user_scores')
    .select('total_score')
    .where('user_id', '=', userId)
    .executeTakeFirst();
  return row?.total_score ?? 0;
}
