import { adminDatabaseSettings } from '../config.js';
import { createDb, createPool } from '../db.js';
import { addUser, changePassword, removeUser } from '../services/user-admin.js';
import { createPrompt } from './prompt.js';

const usage = 'Usage: npm run user -- add|passwd|remove <email>';

// Without an answer in this time the command stops, and its temporary container is removed.
const prompt = createPrompt({
  input: process.stdin,
  output: process.stdout,
  terminal: process.stdin.isTTY === true,
  timeoutMs: 2 * 60 * 1000,
});
const ask = prompt.ask;

async function askNewPassword(): Promise<string> {
  const password = await ask('New password: ', true);
  if ((await ask('Repeat it: ', true)) !== password) throw new Error('The passwords differ');
  return password;
}

async function main(): Promise<void> {
  const [command, email] = process.argv.slice(2);
  if (!email || !['add', 'passwd', 'remove'].includes(command ?? '')) throw new Error(usage);

  const db = createDb(createPool(adminDatabaseSettings()));
  try {
    if (command === 'add') {
      await addUser(db, email, await askNewPassword());
      console.log(`Added ${email}`);
    } else if (command === 'passwd') {
      await changePassword(db, email, await askNewPassword());
      console.log(`Changed the password of ${email} and signed them out`);
    } else {
      const reply = await ask(`Remove ${email} with their stars and scores? Type yes: `);
      if (reply !== 'yes') throw new Error('Nothing removed');
      await removeUser(db, email);
      console.log(`Removed ${email}`);
    }
  } finally {
    await db.destroy();
  }
}

try {
  await main();
} catch (error) {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
} finally {
  prompt.close();
}
