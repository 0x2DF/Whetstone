import * as z from './zod.js';
import { text } from './fields.js';

export const entryIdSchema = z.number().int().positive().max(2147483647);

export const checkSchema = z.object({
  id: entryIdSchema,
  answer: text(500),
});

export type Check = z.infer<typeof checkSchema>;

/** A word's clues with the word itself masked. */
export interface Clue {
  id: number;
  definition: string;
  examples: string[];
  synonyms: string[];
  score: number;
}

/** `clue` is null when there are no words yet. */
export interface NextClue {
  clue: Clue | null;
}

export interface CheckResult {
  correct: boolean;
  answer: string;
  wordScore: number;
  totalScore: number;
}
