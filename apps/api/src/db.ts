import { Kysely, PostgresDialect, type Generated, type GeneratedAlways } from 'kysely';
import pg from 'pg';

export interface Database {
  users: {
    id: GeneratedAlways<number>;
    email: string;
    password_hash: string;
  };
  words: {
    id: GeneratedAlways<number>;
    word: string;
    definition: string;
    examples: string;
    synonyms: Generated<string>;
    word_key: string;
  };
  phrases: {
    id: GeneratedAlways<number>;
    type: 'phrase' | 'quote';
    author: Generated<string>;
    phrase: string;
    interpretation: string;
    unverified_author: Generated<boolean>;
    phrase_key: string;
  };
  user_entry_stats: {
    id: GeneratedAlways<number>;
    user_id: number;
    word_id: number | null;
    phrase_id: number | null;
    starred: Generated<boolean>;
    score: Generated<number>;
    last_practiced: Date | null;
  };
  user_scores: {
    user_id: number;
    total_score: Generated<number>;
  };
  session: {
    sid: string;
    sess: unknown;
    expire: Date;
  };
}

export type Db = Kysely<Database>;

export function createPool(settings: pg.PoolConfig): pg.Pool {
  const pool = new pg.Pool({ connectionTimeoutMillis: 3000, ...settings });
  // Without a listener, a dropped idle connection (a database restart) ends the process.
  pool.on('error', (error) => console.error('Database connection lost:', error.message));
  return pool;
}

/** Destroying the returned object also ends the pool. */
export function createDb(pool: pg.Pool): Db {
  return new Kysely<Database>({ dialect: new PostgresDialect({ pool }) });
}
