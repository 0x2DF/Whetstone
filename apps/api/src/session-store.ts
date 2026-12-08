import connectPgSimple from 'connect-pg-simple';
import session from 'express-session';
import type pg from 'pg';

const PgStore = connectPgSimple(session);

/** The table comes from a migration; the app account cannot create one. */
export function createSessionStore(pool: pg.Pool, prune = true) {
  return new PgStore({ pool, ...(prune ? {} : { pruneSessionInterval: false as const }) });
}
