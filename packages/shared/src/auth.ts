import * as z from './zod.js';
import { text } from './fields.js';

export const loginSchema = z.object({
  email: text(320).trim().min(1, 'Required'),
  password: text(200).min(1, 'Required'),
});

export type Login = z.infer<typeof loginSchema>;

export interface Me {
  email: string;
  totalScore: number;
}
