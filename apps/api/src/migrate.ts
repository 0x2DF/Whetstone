import { fileURLToPath } from 'node:url';
import { runner } from 'node-pg-migrate';
import type pg from 'pg';

// The repository root is three levels up, both from src and from dist.
const migrations = fileURLToPath(new URL('../../../db/migrations', import.meta.url));

/** Needs the administrator account. */
export async function migrate(settings: pg.ClientConfig, quiet = false): Promise<void> {
  await runner({
    databaseUrl: settings,
    dir: migrations,
    direction: 'up',
    migrationsTable: 'pgmigrations',
    ...(quiet ? { log: () => {} } : {}),
  });
}
