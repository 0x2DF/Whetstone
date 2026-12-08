import { describe, expect, it } from 'vitest';
import { mask } from './mask.js';

describe('mask', () => {
  it.each([
    ['abhor', 'I abhor traffic.', 'I _____ traffic.'],
    ['Abhor', 'She ABHORRED it.', 'She _____ it.'],
    ['abhor', 'an abhorrent act', 'an _____ act'],
    ['arise', 'Problems arising daily', 'Problems _____ daily'],
    ['vilify', 'He was vilified.', 'He was _____.'],
    ['abash', 'unabashed joy', '_____ joy'],
    ['Err', 'He erred.', 'He _____.'],
    ['ban', 'They banned it.', 'They _____ it.'],
    ['Melodramatic', 'full of melodrama', 'full of _____'],
    ['Persuasive', 'hard to persuade', 'hard to _____'],
    ['naïve', 'a naive plan', 'a _____ plan'],
    ['Bona fide', 'a bonafide offer', 'a _____ offer'],
    ['Bonafide', 'a bona-fide offer', 'a _____ offer'],
    ['D. O. A.', 'The patient was DOA.', 'The patient was _____.'],
    ['Faux pas', 'two faux pas, then another faux-pas', 'two _____, then another _____'],
  ])('hides %s in "%s"', (answer, text, expected) => {
    expect(mask(text, answer)).toBe(expected);
  });

  it('leaves unrelated words alone', () => {
    const text = 'The cat sat on a category of mats.';
    expect(mask(text, 'dog')).toBe(text);
    expect(mask(text, 'at')).toBe(text);
    expect(mask('ran the race', 'rant')).toBe('ran the race');
  });
});
