import * as z from 'zod';

export const starSchema = z.object({ starred: z.boolean() });

export type Star = z.infer<typeof starSchema>;
