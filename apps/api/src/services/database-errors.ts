function hasCode(error: unknown, code: string): boolean {
  return typeof error === 'object' && error !== null && 'code' in error && error.code === code;
}

export const isDuplicate = (error: unknown) => hasCode(error, '23505');

/** A referenced row, here a word or phrase, does not exist. */
export const isMissingReference = (error: unknown) => hasCode(error, '23503');
