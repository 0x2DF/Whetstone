import { sql } from 'kysely';
import request from 'supertest';
import { createApp } from '../app.js';
import { createDb, createPool } from '../db.js';
import { addUser } from '../services/user-admin.js';
import { createSessionStore } from '../session-store.js';
import { adminSettings, appSettings } from './database.js';

export const ORIGIN = 'https://whetstone.test';
export const PASSWORD = 'correct horse battery';

export function createHarness() {
  // The app under test connects with the limited account, as in production.
  const pool = createPool(appSettings());
  const db = createDb(pool);
  const admin = createDb(createPool(adminSettings()));
  const sessionStore = createSessionStore(pool, false);
  const app = createApp({
    db,
    sessionStore,
    webRoot: 'no-web-files',
    sessionSecret: 'test secret',
    appOrigins: [ORIGIN],
    cookieSecure: false,
    trustProxy: 0,
  });

  return {
    app,
    db,
    admin,

    async reset() {
      await sql`TRUNCATE users, words, phrases, user_entry_stats, user_scores, session
                RESTART IDENTITY CASCADE`.execute(admin);
    },

    /** Creates a user and returns a client that stays signed in as them. */
    async signedIn(email: string) {
      await addUser(admin, email, PASSWORD);
      const agent = request.agent(app);
      await agent.post('/api/auth/login').send({ email, password: PASSWORD }).expect(200);
      return agent;
    },

    async close() {
      await sessionStore.close();
      await db.destroy();
      await admin.destroy();
    },
  };
}

export const aWord = {
  word: 'Abhor',
  definition: 'To abhor is to hate.',
  examples: 'I abhor traffic.\nShe abhorred it, truly; always.',
  synonyms: 'detest, loathe',
};

export const aPhrase = {
  type: 'phrase',
  author: 'Someone',
  phrase: 'Break the ice',
  interpretation: 'Start talking.',
  unverifiedAuthor: true,
};
