import { stemmer } from 'stemmer';
import { matchKey } from './text.js';

export const MASK = '_____';

interface Token {
  key: string;
  start: number;
  end: number;
}

function tokenize(text: string): Token[] {
  return Array.from(text.matchAll(/[\p{L}\p{N}\p{M}]+/gu), (match) => ({
    key: matchKey(match[0]),
    start: match.index,
    end: match.index + match[0].length,
  }));
}

function sameStem(a: string, b: string): boolean {
  return a === b || stemmer(a) === stemmer(b);
}

/** Plain endings the stemmer misses on short words: "err" and "erred", "ban" and "banned". */
function addsEnding(token: string, answer: string): boolean {
  if (answer.length < 3 || !token.startsWith(answer)) return false;
  let ending = token.slice(answer.length);
  if (ending.length > 2 && ending.startsWith(answer.slice(-1))) ending = ending.slice(1);
  return ['s', 'es', 'd', 'ed', 'ing'].includes(ending);
}

/** Close relatives with a long shared beginning: "persuasive" and "persuade". */
function sharesRoot(a: string, b: string): boolean {
  let shared = 0;
  while (shared < a.length && a[shared] === b[shared]) shared++;
  return shared >= 6 && a.length - shared <= 4 && b.length - shared <= 4;
}

/** Whether a single word in a clue gives away a single-word answer. */
function revealsWord(token: string, answer: string): boolean {
  if (sameStem(token, answer) || addsEnding(token, answer) || sharesRoot(token, answer)) {
    return true;
  }
  // Longer forms such as "abhorrent" or "unabashed". Hiding too much is better than too little.
  if (answer.length >= 5) return token.includes(answer);
  return answer.length === 4 && token.startsWith(answer);
}

/** The end of the answer's appearance starting at `from`, or undefined if it is not there. */
function findEnd(tokens: Token[], from: number, answer: Token[], key: string): number | undefined {
  const first = tokens[from]!;

  // Word for word, allowing each word its own ending: "breaking the ice".
  if (answer.length === 1) {
    if (revealsWord(first.key, key)) return first.end;
  } else if (answer.every((word, i) => sameStem(tokens[from + i]?.key ?? '', word.key))) {
    return tokens[from + answer.length - 1]!.end;
  }

  // Written with different spacing: "bonafide" and "bona fide", "DOA" and "D. O. A.".
  let joined = '';
  for (let i = from; i < tokens.length && joined.length < key.length; i++) {
    joined += tokens[i]!.key;
    if (sameStem(joined, key)) return tokens[i]!.end;
  }
  return undefined;
}

/** Replaces the answer, including its other forms, wherever it appears in the text. */
export function mask(text: string, answer: string): string {
  const key = matchKey(answer);
  if (!key) return text;
  const words = tokenize(answer);
  const tokens = tokenize(text);

  let result = '';
  let copied = 0;
  for (let i = 0; i < tokens.length; i++) {
    const { start } = tokens[i]!;
    if (start < copied) continue;
    const end = findEnd(tokens, i, words, key);
    if (end === undefined) continue;
    result += text.slice(copied, start) + MASK;
    copied = end;
  }
  return result + text.slice(copied);
}
