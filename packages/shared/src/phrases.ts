import * as z from './zod.js';
import { keyText, requiredText, text } from './fields.js';

const phraseFields = {
  type: z.enum(['phrase', 'quote']),
  author: text(200).trim().default(''),
  phrase: keyText(600),
  interpretation: requiredText(5000),
};

/** For editing. The unverified flag only changes when the author does. */
export const phraseEditSchema = z.object(phraseFields);

export const phraseInputSchema = z
  .object({ ...phraseFields, unverifiedAuthor: z.boolean().default(false) })
  .refine((value) => !value.unverifiedAuthor || value.author !== '', {
    path: ['unverifiedAuthor'],
    message: 'An empty author cannot be unverified',
  });

export type PhraseEdit = z.output<typeof phraseEditSchema>;
export type PhraseInput = z.input<typeof phraseInputSchema>;
export type CleanPhrase = z.output<typeof phraseInputSchema>;

export interface Phrase extends CleanPhrase {
  id: number;
  starred: boolean;
}
