import type { Login, Me } from '@whetstone/shared';
import type { Db } from '../db.js';
import { HttpError } from '../http/errors.js';
import { findTotalScore } from '../queries/stats.js';
import { findUserByEmail, findUserById } from '../queries/users.js';
import { verifyPassword } from './passwords.js';

export async function signIn(db: Db, { email, password }: Login): Promise<number> {
  const user = await findUserByEmail(db, email);
  if (!(await verifyPassword(user?.password_hash, password)) || !user) {
    throw new HttpError(401, 'Wrong email or password');
  }
  return user.id;
}

export async function describeUser(db: Db, userId: number): Promise<Me> {
  const user = await findUserById(db, userId);
  if (!user) throw new HttpError(401, 'Not signed in');
  return { email: user.email, totalScore: await findTotalScore(db, userId) };
}
