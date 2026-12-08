import { describe, expect, it } from 'vitest';
import { matchKey, normalizeExamples, normalizeSynonyms } from './text.js';

describe('matchKey', () => {
  it('ignores case, spaces, accents and punctuation', () => {
    expect(matchKey('  Déjà-Vu! ')).toBe('dejavu');
    expect(matchKey('D. O. A.')).toBe(matchKey('doa'));
    expect(matchKey('naive')).toBe(matchKey('naïve'));
  });

  it('has no typo tolerance and keeps letters that do not decompose', () => {
    expect(matchKey('abbhor')).not.toBe(matchKey('abhor'));
    expect(matchKey('smørrebrød')).toBe('smørrebrød');
  });
});

describe('normalizing', () => {
  it('splits synonyms on commas and semicolons and drops blanks and repeats', () => {
    expect(normalizeSynonyms(' Genuine;Real, ,genuine,\nTrue ')).toEqual([
      'Genuine',
      'Real',
      'True',
    ]);
    expect(normalizeSynonyms('')).toEqual([]);
  });

  it('never splits examples on commas or semicolons', () => {
    const sentence = 'He left, quietly; nobody noticed.';
    expect(normalizeExamples(`${sentence}\r\n\n  Second one. `)).toEqual([sentence, 'Second one.']);
    expect(normalizeExamples([sentence, sentence])).toEqual([sentence]);
  });
});
