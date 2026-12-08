import { sql } from 'kysely';
import type { Db } from '../db.js';

export function findUserByEmail(db: Db, email: string) {
  return db
    .selectFrom('users')
    .selectAll()
    .where(sql<boolean>`lower(email) = lower(${email})`)
    .executeTakeFirst();
}

export function findUserById(db: Db, id: number) {
  return db.selectFrom('users').select(['id', 'email']).where('id', '=', id).executeTakeFirst();
}

// The rest need the administrator account.

export async function insertUser(db: Db, email: string, passwordHash: string): Promise<void> {
  await db.insertInto('users').values({ email, password_hash: passwordHash }).execute();
}

export async function updatePassword(db: Db, id: number, passwordHash: string): Promise<void> {
  await db.updateTable('users').set({ password_hash: passwordHash }).where('id', '=', id).execute();
}

export async function deleteUser(db: Db, id: number): Promise<void> {
  await db.deleteFrom('users').where('id', '=', id).execute();
}

export async function deleteSessionsOfUser(db: Db, id: number): Promise<void> {
  await db
    .deleteFrom('session')
    .where(sql<boolean>`sess ->> 'userId' = ${String(id)}`)
    .execute();
}
