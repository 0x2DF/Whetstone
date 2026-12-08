import pg from 'pg';
import { adminDatabaseSettings, loadConfig } from '../config.js';
import { migrate } from '../migrate.js';

// A database of its own: the tests never touch the real one.
export const TEST_DATABASE = 'whetstone_test';

export const adminSettings = () => ({ ...adminDatabaseSettings(), database: TEST_DATABASE });

export function appSettings() {
  process.env['SESSION_SECRET'] ??= 'test';
  process.env['APP_ORIGINS'] ??= 'https://test';
  return { ...loadConfig().database, database: TEST_DATABASE };
}

/** Runs once before all tests: a fresh database built by the migrations. */
export default async function setup(): Promise<void> {
  const client = new pg.Client({ ...adminDatabaseSettings(), database: 'postgres' });
  try {
    await client.connect();
  } catch (error) {
    throw new Error(
      'The tests need Postgres. Start it with: ' +
        'docker compose -f compose.yaml -f compose.dev.yaml up -d db',
      { cause: error },
    );
  }
  await client.query(`DROP DATABASE IF EXISTS ${TEST_DATABASE} WITH (FORCE)`);
  await client.query(`CREATE DATABASE ${TEST_DATABASE}`);
  await client.end();
  await migrate(adminSettings(), true);
}
