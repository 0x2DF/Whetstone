import * as z from './zod.js';
import { keyText, requiredText, textOrList } from './fields.js';
import { normalizeExamples, normalizeSynonyms } from './text.js';

export const wordInputSchema = z.object({
  word: keyText(100),
  definition: requiredText(5000),
  examples: textOrList(5000)
    .transform(normalizeExamples)
    .refine((examples) => examples.length > 0, 'Required'),
  synonyms: textOrList(2000).default('').transform(normalizeSynonyms),
});

/** What a client sends. */
export type WordInput = z.input<typeof wordInputSchema>;
/** The same after normalising. */
export type CleanWord = z.output<typeof wordInputSchema>;

export interface Word extends CleanWord {
  id: number;
  starred: boolean;
  score: number;
}
