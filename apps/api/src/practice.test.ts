import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { drawWordId } from './queries/practice.js';
import { aWord, createHarness } from './test/harness.js';

const harness = createHarness();
const { db, admin } = harness;
let me: Awaited<ReturnType<typeof harness.signedIn>>;
let id: number;

beforeEach(async () => {
  await harness.reset();
  me = await harness.signedIn('a@example.com');
});
afterAll(() => harness.close());

async function addWord(word = aWord) {
  id = (await me.post('/api/words').send(word).expect(201)).body.id;
}

const check = async (answer: string) =>
  (await me.post('/api/practice/check').send({ id, answer }).expect(200)).body;

/** Sets the signed-in user's scores directly. */
async function setScores(score: number, total: number) {
  await admin
    .insertInto('user_entry_stats')
    .values({ user_id: 1, word_id: id, score })
    .onConflict((oc) => oc.columns(['user_id', 'word_id']).doUpdateSet({ score }))
    .execute();
  await admin
    .insertInto('user_scores')
    .values({ user_id: 1, total_score: total })
    .onConflict((oc) => oc.column('user_id').doUpdateSet({ total_score: total }))
    .execute();
}

describe('drawing a word', () => {
  it('gives nothing when there are no words', async () => {
    expect((await me.get('/api/practice/next').expect(200)).body).toEqual({ clue: null });
  });

  it('never sends the answer', async () => {
    await addWord({ ...aWord, synonyms: 'abhorrence, loathe' });
    const response = await me.get('/api/practice/next').expect(200);
    expect(response.text.toLowerCase()).not.toContain('abhor');
    expect(response.body.clue).toEqual({
      id,
      definition: 'To _____ is to hate.',
      examples: ['I _____ traffic.', 'She _____ it, truly; always.'],
      synonyms: ['_____', 'loathe'],
      score: 0,
    });
  });

  it('prefers words with low scores', async () => {
    await addWord();
    const known = id;
    await setScores(100, 0);
    await addWord({ ...aWord, word: 'Loathe' });
    let drawsOfKnown = 0;
    for (let i = 0; i < 200; i++) if ((await drawWordId(db, 1)) === known) drawsOfKnown++;
    // Expected about 2 of 200, since the weights are 1/101 and 1.
    expect(drawsOfKnown).toBeLessThan(20);
  });
});

describe('checking an answer', () => {
  beforeEach(() => addWord());

  it('ignores case, spaces, accents and punctuation but not typos', async () => {
    expect(await check(' Áb-HOR! ')).toEqual({
      correct: true,
      answer: 'Abhor',
      wordScore: 1,
      totalScore: 1,
    });
    expect(await check('abbhor')).toMatchObject({ correct: false, wordScore: 0, totalScore: 0 });
  });

  it('counts an empty answer as wrong and does not go below zero', async () => {
    expect(await check('')).toMatchObject({ correct: false, wordScore: 0, totalScore: 0 });
    expect(await check('')).toMatchObject({ wordScore: 0, totalScore: 0 });
  });

  it('stops a word at 100 while the overall score still rises', async () => {
    await setScores(100, 500);
    expect(await check('abhor')).toMatchObject({ wordScore: 100, totalScore: 501 });
  });

  it('stops the overall score at the integer maximum', async () => {
    await setScores(5, 2147483647);
    expect(await check('abhor')).toMatchObject({ wordScore: 6, totalScore: 2147483647 });
  });

  it('loses no points when checks arrive together', async () => {
    await Promise.all(Array.from({ length: 20 }, () => check('abhor')));
    expect((await me.get('/api/me')).body.totalScore).toBe(20);
    expect((await me.get('/api/words')).body[0].score).toBe(20);
  });

  it('keeps scores private to each user', async () => {
    await check('abhor');
    const other = await harness.signedIn('b@example.com');
    expect((await other.get('/api/me')).body.totalScore).toBe(0);
    expect((await other.get('/api/words')).body[0].score).toBe(0);
  });

  it('reports a word that is gone and changes nothing', async () => {
    await me.post('/api/practice/check').send({ id: 999, answer: 'x' }).expect(404);
    expect((await me.get('/api/me')).body.totalScore).toBe(0);
  });
});
