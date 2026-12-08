import * as z from './zod.js';

export const healthSchema = z.object({
  status: z.enum(['ok', 'error']),
});

export type Health = z.infer<typeof healthSchema>;
