import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import session from 'express-session';
import request from 'supertest';
import { afterAll, describe, expect, it } from 'vitest';
import { createApp } from './app.js';
import { createDb, createPool } from './db.js';

const webRoot = mkdtempSync(join(tmpdir(), 'whetstone-web-'));
writeFileSync(join(webRoot, 'index.html'), '<app-root></app-root>');

// Nothing listens on port 1, so every query fails.
const db = createDb(createPool({ host: '127.0.0.1', port: 1 }));
const app = createApp({
  db,
  webRoot,
  sessionStore: new session.MemoryStore(),
  sessionSecret: 'test secret',
  appOrigins: [],
  cookieSecure: true,
  trustProxy: 0,
});

afterAll(async () => {
  await db.destroy();
  rmSync(webRoot, { recursive: true });
});

describe('app', () => {
  it('reports an unreachable database', async () => {
    const response = await request(app).get('/api/health');
    expect(response.status).toBe(503);
    expect(response.body).toEqual({ status: 'error' });
  });

  it('does not force HTTPS on other apps sharing the host name', async () => {
    const response = await request(app).get('/lexicon');
    expect(response.headers['strict-transport-security']).toBeUndefined();
  });

  it('serves the front end for page addresses', async () => {
    const response = await request(app).get('/lexicon');
    expect(response.status).toBe(200);
    expect(response.text).toContain('<app-root>');
  });

  it('does not serve the front end for unknown API paths or missing files', async () => {
    const api = await request(app).get('/api/nothing');
    expect(api.status).toBe(404);
    expect(api.body).toEqual({ error: 'Not found' });
    expect((await request(app).get('/missing.js')).status).toBe(404);
  });
});
