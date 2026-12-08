import { search, Searchable } from './search';

const word = (
  id: number,
  title: string,
  definition: string,
  ...synonyms: string[]
): Searchable => ({
  id,
  fields: [[title], [definition], synonyms],
  meaning: 1,
});

const WORDS = [
  word(1, 'Abhor', 'v. To regard with horror.', 'detest', 'loathe'),
  word(2, 'Horde', 'A large crowd of people.'),
  word(3, 'Dread', 'Great fear.', 'horror'),
  word(4, 'Awful', 'Horribly bad.'),
  word(5, 'Naïve', 'Lacking experience.'),
];

const titles = (typed: string) =>
  search(WORDS, typed).map(({ title }) => title.before + title.match + title.after);

describe('search', () => {
  it('lists the word, then the definition, then the synonyms, starts first', () => {
    expect(titles('hor')).toEqual(['Horde', 'Abhor', 'Awful', 'Dread']);
  });

  it('lists an entry once, in its highest group', () => {
    expect(titles('abhor')).toEqual(['Abhor']);
  });

  it('ignores case, accents and surrounding spaces', () => {
    expect(titles('  NAIVE ')).toEqual(['Naïve']);
    expect(titles('naïve')).toEqual(['Naïve']);
  });

  it('matches a curly apostrophe with a straight one', () => {
    const entries = [word(1, 'I can’t say', 'x')];
    expect(search(entries, "can't")[0]!.title.match).toBe('can’t');
  });

  it('highlights the typed letters, also where accents differ', () => {
    expect(search(WORDS, 'naiv')[0]!.title).toEqual({ before: '', match: 'Naïv', after: 'e' });
    // The accent typed as a separate character stays with its letter.
    const decomposed = [word(1, 'Cafe\u0301 society', 'x')];
    expect(search(decomposed, 'cafe')[0]!.title.match).toBe('Cafe\u0301');
  });

  it('previews the definition, or the synonyms when the match is there', () => {
    const [abhor] = search(WORDS, 'abh');
    expect(abhor!.preview).toEqual({ before: 'v. To regard with horror.', match: '', after: '' });
    const [byName] = search(WORDS, 'loath');
    expect(byName!.preview).toEqual({ before: 'detest · ', match: 'loath', after: 'e' });
  });

  it('starts a preview near a match that is far along', () => {
    const entries = [word(1, 'Long', 'one two three four five six seven eight nine needle end')];
    expect(search(entries, 'needle')[0]!.preview).toEqual({
      before: '…eight nine ',
      match: 'needle',
      after: ' end',
    });
  });

  it('finds nothing for an empty box', () => {
    expect(search(WORDS, '   ')).toEqual([]);
  });
});
