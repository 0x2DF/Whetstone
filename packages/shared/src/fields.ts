import * as z from './zod.js';
import { matchKey } from './text.js';

const missing = (issue: { input?: unknown }) =>
  issue.input === undefined ? 'Required' : undefined;

// Postgres cannot store the NUL character in text.
export const text = (max: number) =>
  z
    .string({ error: missing })
    .max(max, `Use at most ${max} characters`)
    .refine((value) => !value.includes('\0'), 'Contains a character that cannot be saved');

export const requiredText = (max: number) => text(max).trim().min(1, 'Required');

/** Required text that is compared by its match key, so it needs a letter or digit. */
export const keyText = (max: number) =>
  requiredText(max).refine((value) => matchKey(value) !== '', 'Needs a letter or digit');

export const textOrList = (max: number) =>
  z.union([text(max), z.array(text(max)).max(200)], { error: missing });
