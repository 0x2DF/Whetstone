import * as z from 'zod';
import type { Db } from '../db.js';
import * as users from '../queries/users.js';
import { isDuplicate } from './database-errors.js';
import { hashPassword } from './passwords.js';

const MIN_PASSWORD = 8;

async function existingUser(db: Db, email: string) {
  const user = await users.findUserByEmail(db, email);
  if (!user) throw new Error(`No user with the email ${email}`);
  return user;
}

function checkPassword(password: string): void {
  if (password.length < MIN_PASSWORD || password.length > 200) {
    throw new Error(`The password needs ${MIN_PASSWORD} to 200 characters`);
  }
}

export async function addUser(db: Db, email: string, password: string): Promise<void> {
  if (!z.email().safeParse(email).success) throw new Error(`Not an email address: ${email}`);
  checkPassword(password);
  try {
    await users.insertUser(db, email, await hashPassword(password));
  } catch (error) {
    throw isDuplicate(error) ? new Error(`${email} already exists`) : error;
  }
}

/** Also signs the user out everywhere. */
export async function changePassword(db: Db, email: string, password: string): Promise<void> {
  checkPassword(password);
  const user = await existingUser(db, email);
  const passwordHash = await hashPassword(password);
  await db.transaction().execute(async (trx) => {
    await users.updatePassword(trx, user.id, passwordHash);
    await users.deleteSessionsOfUser(trx, user.id);
  });
}

/** Their stars and scores go with them. */
export async function removeUser(db: Db, email: string): Promise<void> {
  const user = await existingUser(db, email);
  await db.transaction().execute(async (trx) => {
    await users.deleteSessionsOfUser(trx, user.id);
    await users.deleteUser(trx, user.id);
  });
}
