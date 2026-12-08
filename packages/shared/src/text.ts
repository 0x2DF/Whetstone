/** Ignores case, spaces, accents and punctuation. Used for answers and for duplicates. */
export function matchKey(text: string): string {
  return text
    .normalize('NFKD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]/gu, '');
}

/** Trims, drops blanks and drops repeats that differ only in capitals. */
function tidy(items: string[]): string[] {
  const seen = new Map<string, string>();
  for (const item of items.map((value) => value.trim()).filter(Boolean)) {
    const key = item.toLowerCase();
    if (!seen.has(key)) seen.set(key, item);
  }
  return [...seen.values()];
}

/** Examples are one per line. Commas and semicolons belong to the sentence. */
export function normalizeExamples(input: string | string[]): string[] {
  return tidy([input].flat().flatMap((value) => value.split(/\r\n|\r|\n/)));
}

export function normalizeSynonyms(input: string | string[]): string[] {
  return tidy([input].flat().flatMap((value) => value.split(/[,;\r\n]/)));
}
