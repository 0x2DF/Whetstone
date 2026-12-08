import { createInterface } from 'node:readline';
import { Writable } from 'node:stream';
import { adminDatabaseSettings } from '../config.js';
import { createDb, createPool } from '../db.js';
import { addUser, changePassword, removeUser } from '../services/user-admin.js';

const usage = 'Usage: npm run user -- add|passwd|remove <email>';

// While muted, what is typed is not shown.
let muted = false;
const output = new Writable({
  write(chunk, _encoding, done) {
    if (!muted) process.stdout.write(chunk);
    done();
  },
});
// One reader for the whole run, so no input is lost between questions.
const input = createInterface({
  input: process.stdin,
  output,
  terminal: process.stdin.isTTY === true,
});
const lines = input[Symbol.asyncIterator]();

async function ask(question: string, hidden = false): Promise<string> {
  process.stdout.write(question);
  muted = hidden;
  const { value, done } = await lines.next();
  muted = false;
  if (hidden) process.stdout.write('\n');
  if (done) throw new Error('No answer given');
  return value;
}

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
  input.close();
}
