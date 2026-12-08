import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { aPhrase, aWord, createHarness } from './test/harness.js';

const harness = createHarness();
let me: Awaited<ReturnType<typeof harness.signedIn>>;
let other: typeof me;

beforeEach(async () => {
  await harness.reset();
  me = await harness.signedIn('a@example.com');
  other = await harness.signedIn('b@example.com');
});
afterAll(() => harness.close());

describe('words', () => {
  it('are saved in one clean format and listed for everyone', async () => {
    const added = await me.post('/api/words').send(aWord).expect(201);
    expect(added.body).toEqual({
      id: 1,
      word: 'Abhor',
      definition: aWord.definition,
      examples: ['I abhor traffic.', 'She abhorred it, truly; always.'],
      synonyms: ['detest', 'loathe'],
      starred: false,
      score: 0,
    });
    expect((await other.get('/api/words')).body).toEqual([added.body]);
    const stored = await harness.admin.selectFrom('words').selectAll().executeTakeFirstOrThrow();
    expect(stored.synonyms).toBe('detest; loathe');
  });

  it('are rejected when a required field is blank', async () => {
    const response = await me.post('/api/words').send({ word: ' ' }).expect(400);
    expect(Object.keys(response.body.fields)).toEqual(['word', 'definition', 'examples']);
  });

  it('are rejected when they differ from another only in case, accents or spacing', async () => {
    const first = await me.post('/api/words').send(aWord).expect(201);
    const again = await other
      .post('/api/words')
      .send({ ...aWord, word: ' ab-HÓR ' })
      .expect(409);
    expect(again.body).toEqual({ error: 'Already in the list', id: first.body.id });

    const second = await me
      .post('/api/words')
      .send({ ...aWord, word: 'Detest' })
      .expect(201);
    await me.put(`/api/words/${second.body.id}`).send(aWord).expect(409);
  });

  it('can be edited, and report when they are gone', async () => {
    const { body } = await me.post('/api/words').send(aWord).expect(201);
    const edit = { ...aWord, word: 'abhor', synonyms: '' };
    const edited = await other.put(`/api/words/${body.id}`).send(edit).expect(200);
    expect(edited.body).toMatchObject({ word: 'abhor', synonyms: [] });

    await me.put('/api/words/999').send(aWord).expect(404);
    await me.put('/api/words/999/star').send({ starred: true }).expect(404);
    await me.put('/api/words/99999999999/star').send({ starred: true }).expect(404);
    await me.put('/api/words/abc').send(aWord).expect(404);
  });

  it('keep stars private to each user', async () => {
    const { body } = await me.post('/api/words').send(aWord).expect(201);
    // A user id in the request changes nothing: it comes from the session.
    await me
      .put(`/api/words/${body.id}/star`)
      .send({ starred: true, userId: 2, user_id: 2 })
      .expect(204);
    expect((await me.get('/api/words')).body[0].starred).toBe(true);
    expect((await other.get('/api/words')).body[0].starred).toBe(false);
    await me.put(`/api/words/${body.id}/star`).send({ starred: false }).expect(204);
    expect((await me.get('/api/words')).body[0].starred).toBe(false);
  });
});

describe('phrases', () => {
  it('are unique across both types', async () => {
    await me.post('/api/phrases').send(aPhrase).expect(201);
    await me
      .post('/api/phrases')
      .send({ ...aPhrase, type: 'quote', phrase: 'break the ICE!' })
      .expect(409);
  });

  it('keep the unverified mark until the author is confirmed or changed', async () => {
    const { body } = await me.post('/api/phrases').send(aPhrase).expect(201);
    expect(body.unverifiedAuthor).toBe(true);
    const url = `/api/phrases/${body.id}`;
    const { unverifiedAuthor: _flag, ...edit } = aPhrase;

    const sameAuthor = await me.put(url).send({ ...edit, interpretation: 'Begin.' });
    expect(sameAuthor.body.unverifiedAuthor).toBe(true);
    const confirmed = await other.post(`${url}/confirm-author`).expect(200);
    expect(confirmed.body.unverifiedAuthor).toBe(false);

    await harness.admin.updateTable('phrases').set({ unverified_author: true }).execute();
    const newAuthor = await me.put(url).send({ ...edit, author: 'Someone Else' });
    expect(newAuthor.body.unverifiedAuthor).toBe(false);
    await me.post('/api/phrases/999/confirm-author').expect(404);
  });

  it('keep stars private to each user', async () => {
    const { body } = await me.post('/api/phrases').send(aPhrase).expect(201);
    await me.put(`/api/phrases/${body.id}/star`).send({ starred: true }).expect(204);
    expect((await me.get('/api/phrases')).body[0].starred).toBe(true);
    expect((await other.get('/api/phrases')).body[0].starred).toBe(false);
  });
});
