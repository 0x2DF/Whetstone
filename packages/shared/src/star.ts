import * as z from './zod.js';

export const starSchema = z.object({ starred: z.boolean() });

export type Star = z.infer<typeof starSchema>;
