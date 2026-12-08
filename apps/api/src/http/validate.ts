import { entryIdSchema } from '@whetstone/shared';
import type { Request } from 'express';
import type * as z from 'zod';
import { HttpError, notFound } from './errors.js';

export function parseBody<T extends z.ZodType>(schema: T, req: Request): z.output<T> {
  const result = schema.safeParse(req.body ?? {});
  if (result.success) return result.data;
  const fields: Record<string, string> = {};
  for (const issue of result.error.issues) fields[issue.path.join('.')] ??= issue.message;
  throw new HttpError(400, 'Validation failed', { fields });
}

export function entryId(req: Request): number {
  const result = entryIdSchema.safeParse(Number(req.params['id']));
  if (!result.success) throw notFound();
  return result.data;
}
