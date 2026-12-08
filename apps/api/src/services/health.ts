import type { Health } from '@whetstone/shared';
import type { Db } from '../db.js';
import { pingDatabase } from '../queries/health.js';

export async function checkHealth(db: Db): Promise<Health> {
  try {
    await pingDatabase(db);
    return { status: 'ok' };
  } catch (error) {
    console.error('Health check failed:', error);
    return { status: 'error' };
  }
}
