import { hash, verify } from '@node-rs/argon2';

// The library's default algorithm is Argon2id.
export const hashPassword = (password: string): Promise<string> => hash(password);

// Compared against when there is no such user, so both cases take as long.
const dummyHash = hash('no such user');

export async function verifyPassword(
  passwordHash: string | undefined,
  password: string,
): Promise<boolean> {
  const matches = await verify(passwordHash ?? (await dummyHash), password);
  return matches && passwordHash !== undefined;
}
