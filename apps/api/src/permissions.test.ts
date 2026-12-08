import { sql } from 'kysely';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { aPhrase, aWord, createHarness } from './test/harness.js';

const harness = createHarness();
const { db, admin } = harness;

beforeEach(() => harness.reset());
afterAll(() => harness.close());

describe("the app's database account", () => {
  it.each([
    "INSERT INTO users (email, password_hash) VALUES ('x@y.z', 'x')",
    "UPDATE users SET password_hash = 'x'",
    'DELETE FROM users',
    'TRUNCATE users CASCADE',
    'DELETE FROM words',
    'DELETE FROM phrases',
    'TRUNCATE words CASCADE',
    'TRUNCATE phrases CASCADE',
    'DELETE FROM user_entry_stats',
    'DELETE FROM user_scores',
    'CREATE TABLE sneaky (id int)',
    'DROP TABLE words',
  ])('cannot run: %s', async (statement) => {
    // 42501 is Postgres for "permission denied".
    await expect(sql.raw(statement).execute(db)).rejects.toMatchObject({ code: '42501' });
  });
});

describe('when the administrator deletes', () => {
  async function seed() {
    const agent = await harness.signedIn('a@example.com');
    const word = await agent.post('/api/words').send(aWord).expect(201);
    const phrase = await agent.post('/api/phrases').send(aPhrase).expect(201);
    await agent.put(`/api/words/${word.body.id}/star`).send({ starred: true }).expect(204);
    await agent.put(`/api/phrases/${phrase.body.id}/star`).send({ starred: true }).expect(204);
    await agent.post('/api/practice/check').send({ id: word.body.id, answer: 'abhor' }).expect(200);
    return agent;
  }

  const count = async (table: 'user_entry_stats' | 'user_scores') =>
    (await admin.selectFrom(table).select('user_id').execute()).length;

  it('an entry, its stars and scores go too', async () => {
    const agent = await seed();
    await admin.deleteFrom('words').execute();
    expect(await count('user_entry_stats')).toBe(1);
    await admin.deleteFrom('phrases').execute();
    expect(await count('user_entry_stats')).toBe(0);
    // The overall score is the user's own and stays.
    expect((await agent.get('/api/me')).body.totalScore).toBe(1);
  });

  it('a user, everything of theirs goes and their session stops working', async () => {
    const agent = await seed();
    await admin.deleteFrom('users').execute();
    expect(await count('user_entry_stats')).toBe(0);
    expect(await count('user_scores')).toBe(0);
    await agent.get('/api/words').expect(401);
    expect(await admin.selectFrom('words').select('id').execute()).toHaveLength(1);
  });
});
