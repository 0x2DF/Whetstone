import type { Phrase, Word } from '@whetstone/shared';

/** A word as the server stores it: examples one per line, synonyms joined by "; ". */
export interface StoredWord {
  id: number;
  word: string;
  definition: string;
  examples: string;
  synonyms: string;
  word_key: string;
  starred: boolean;
  score: number;
  last_practiced: string | null;
}

export interface StoredPhrase {
  id: number;
  type: 'phrase' | 'quote';
  author: string;
  phrase: string;
  interpretation: string;
  unverified_author: boolean;
  phrase_key: string;
  starred: boolean;
}

/** Everything the app keeps on the phone. The seed file has the same shape. */
export interface State {
  exportedAt: string;
  email: string;
  totalScore: number;
  words: StoredWord[];
  phrases: StoredPhrase[];
}

const KEY = 'whetstone.local';

let state: State | undefined;

/** The saved state, or the bundled copy of the home server's database on first start. */
export async function load(): Promise<State> {
  if (state) return state;
  const saved = localStorage.getItem(KEY);
  if (saved) {
    state = JSON.parse(saved) as State;
  } else {
    // Loaded only on first start, so later starts skip parsing it.
    const seed = (await import('../data/seed.json')).default as unknown as State;
    state = structuredClone(seed);
    save();
  }
  return state;
}

export function save(): void {
  if (state) localStorage.setItem(KEY, JSON.stringify(state));
}

export function nextId(rows: readonly { id: number }[]): number {
  return rows.reduce((max, row) => Math.max(max, row.id), 0) + 1;
}

export function toWord({
  id,
  word,
  definition,
  examples,
  synonyms,
  starred,
  score,
}: StoredWord): Word {
  return {
    id,
    word,
    definition,
    examples: examples.split('\n'),
    synonyms: synonyms ? synonyms.split('; ') : [],
    starred,
    score,
  };
}

export function toPhrase(row: StoredPhrase): Phrase {
  const { id, type, author, phrase, interpretation, unverified_author, starred } = row;
  return { id, type, author, phrase, interpretation, unverifiedAuthor: unverified_author, starred };
}
