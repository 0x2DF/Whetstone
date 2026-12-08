/** An entry as search sees it. */
export interface Searchable {
  id: number;
  /** Searched in this order. The first is the title; a field can hold several texts. */
  fields: string[][];
  /** The field previewed when the match is in the title. */
  meaning: number;
}

/** A line of a suggestion, cut around the typed letters. */
export interface Line {
  before: string;
  match: string;
  after: string;
}

export interface Suggestion {
  id: number;
  title: Line;
  preview: Line;
}

/** Further along than this, a line starts near the match so the highlight stays on screen. */
const FAR = 24;
const LEAD = 12;

interface Folded {
  text: string;
  /** For each character of `text`, where it came from in the original. */
  from: number[];
}

/** Lower case, without accents, and with plain quote marks, which phone keyboards curl. */
function fold(original: string): Folded {
  let text = '';
  const from: number[] = [];
  let index = 0;
  for (const character of original) {
    const folded = character
      .normalize('NFKD')
      .replace(/\p{M}/gu, '')
      .toLowerCase()
      .replace(/[‘’]/g, "'")
      .replace(/[“”]/g, '"');
    for (let i = 0; i < folded.length; i++) from.push(index);
    text += folded;
    index += character.length;
  }
  return { text, from };
}

/** Where the query first appears, as positions in the original text. */
function locate(original: string, query: string): [number, number] | undefined {
  const { text, from } = fold(original);
  const at = text.indexOf(query);
  if (at < 0) return undefined;
  const start = from[at]!;
  const last = from[at + query.length - 1]!;
  let end = last + String.fromCodePoint(original.codePointAt(last)!).length;
  // An accent typed as its own character belongs to the letter before it.
  while (/^\p{M}/u.test(original.slice(end))) end++;
  return [start, end];
}

function line(text: string, query: string): Line {
  const found = locate(text, query);
  if (!found) return { before: text, match: '', after: '' };
  const [start, end] = found;
  let before = text.slice(0, start);
  if (start > FAR) {
    const space = text.lastIndexOf(' ', start - LEAD);
    before = `…${text.slice(space > start - FAR ? space + 1 : start - LEAD, start)}`;
  }
  return { before, match: text.slice(start, end), after: text.slice(end) };
}

/**
 * Entries holding the typed text: title matches first, then each further field.
 * Within a field, matches at the start come first, then alphabetical order.
 */
export function search(entries: Searchable[], typed: string): Suggestion[] {
  const query = fold(typed.trim()).text;
  if (!query) return [];

  const found: { entry: Searchable; field: number; later: number }[] = [];
  for (const entry of entries) {
    for (let field = 0; field < entry.fields.length; field++) {
      const places = entry.fields[field]!.map((text) => fold(text).text.indexOf(query));
      if (places.every((place) => place < 0)) continue;
      found.push({ entry, field, later: places.includes(0) ? 0 : 1 });
      break;
    }
  }

  const title = (entry: Searchable) => entry.fields[0]!.join(' ');
  found.sort(
    (a, b) =>
      a.field - b.field || a.later - b.later || title(a.entry).localeCompare(title(b.entry)),
  );

  return found.map(({ entry, field }) => ({
    id: entry.id,
    title: line(title(entry), query),
    preview: line(entry.fields[field || entry.meaning]!.join(' · '), query),
  }));
}
