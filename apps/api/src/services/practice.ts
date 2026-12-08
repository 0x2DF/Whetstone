import { mask, matchKey, type Check, type CheckResult, type NextClue } from '@whetstone/shared';
import type { Db } from '../db.js';
import { notFound } from '../http/errors.js';
import { drawWordId, findAnswer } from '../queries/practice.js';
import { addToTotalScore, addToWordScore } from '../queries/stats.js';
import { getWord } from './words.js';

export async function nextClue(db: Db, userId: number): Promise<NextClue> {
  const id = await drawWordId(db, userId);
  if (id === undefined) return { clue: null };
  const word = await getWord(db, userId, id);
  const hide = (text: string) => mask(text, word.word);
  // Built field by field, so the word itself can never ride along.
  return {
    clue: {
      id: word.id,
      definition: hide(word.definition),
      examples: word.examples.map(hide),
      synonyms: word.synonyms.map(hide),
      score: word.score,
    },
  };
}

export async function checkAnswer(db: Db, userId: number, check: Check): Promise<CheckResult> {
  return db.transaction().execute(async (trx) => {
    const word = await findAnswer(trx, check.id);
    if (!word) throw notFound();
    const correct = matchKey(check.answer) === word.word_key;
    const delta = correct ? 1 : -1;
    const wordScore = await addToWordScore(trx, userId, check.id, delta);
    const totalScore = await addToTotalScore(trx, userId, delta);
    return { correct, answer: word.word, wordScore, totalScore };
  });
}
