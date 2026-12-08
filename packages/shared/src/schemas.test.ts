import { describe, expect, it } from 'vitest';
import { phraseInputSchema } from './phrases.js';
import { wordInputSchema } from './words.js';

describe('wordInputSchema', () => {
  it('trims and normalizes', () => {
    const word = wordInputSchema.parse({
      word: ' Abhor ',
      definition: ' To hate. ',
      examples: 'One.\nTwo.',
    });
    expect(word).toEqual({
      word: 'Abhor',
      definition: 'To hate.',
      examples: ['One.', 'Two.'],
      synonyms: [],
    });
  });

  it('says a missing field is required', () => {
    const result = wordInputSchema.safeParse({});
    expect(result.error?.issues.map((issue) => issue.message)).toEqual([
      'Required',
      'Required',
      'Required',
    ]);
  });

  it('rejects blank fields and a word without letters or digits', () => {
    const result = wordInputSchema.safeParse({ word: '?!', definition: '  ', examples: '\n' });
    expect(result.error?.issues.map((issue) => issue.path[0])).toEqual([
      'word',
      'definition',
      'examples',
    ]);
  });
});

describe('phraseInputSchema', () => {
  it('does not allow an unverified empty author', () => {
    const input = { type: 'quote', phrase: 'Be.', interpretation: 'Exist.' };
    expect(phraseInputSchema.safeParse(input).success).toBe(true);
    expect(phraseInputSchema.safeParse({ ...input, unverifiedAuthor: true }).success).toBe(false);
  });
});
