import request from 'supertest';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { addUser, changePassword, removeUser } from './services/user-admin.js';
import { createHarness, ORIGIN, PASSWORD } from './test/harness.js';

const harness = createHarness();
const { app, admin } = harness;
const email = 'a@example.com';

beforeEach(() => harness.reset());
afterAll(() => harness.close());

const login = (body: object) => request(app).post('/api/auth/login').send(body);

describe('sign-in', () => {
  it('works with the right password, whatever the capitals of the email', async () => {
    await addUser(admin, email, PASSWORD);
    const response = await login({ email: 'A@Example.com', password: PASSWORD }).expect(200);
    expect(response.body).toEqual({ email, totalScore: 0 });
    expect(response.headers['set-cookie']?.[0]).toMatch(/^whetstone\.sid=.*HttpOnly/);
  });

  it('gives the same answer for a wrong password and an unknown email', async () => {
    await addUser(admin, email, PASSWORD);
    const wrong = await login({ email, password: 'nope nope' }).expect(401);
    const unknown = await login({ email: 'b@example.com', password: PASSWORD }).expect(401);
    expect(wrong.body).toEqual(unknown.body);
    expect(wrong.headers['set-cookie']).toBeUndefined();
  });

  it('slows down repeated failures for one email only', async () => {
    const target = 'throttled@example.com';
    for (let i = 0; i < 10; i++) await login({ email: target, password: 'wrong' }).expect(401);
    await login({ email: target, password: 'wrong' }).expect(429);
    await login({ email: 'other@example.com', password: 'wrong' }).expect(401);
  });

  it('ends at sign-out', async () => {
    const agent = await harness.signedIn(email);
    await agent.get('/api/me').expect(200);
    await agent.post('/api/auth/logout').expect(204);
    await agent.get('/api/me').expect(401);
  });

  it.each(['/api/me', '/api/words', '/api/phrases', '/api/practice/next'])(
    'is needed for %s',
    async (path) => {
      await request(app).get(path).expect(401);
    },
  );
});

describe('requests from elsewhere', () => {
  it('refuses writes from another site and bodies that are not JSON', async () => {
    const body = { email, password: PASSWORD };
    await login(body).set('Origin', 'https://evil.example').expect(403);
    await request(app).post('/api/auth/login').type('form').send(body).expect(415);
    await login(body).set('Origin', ORIGIN).expect(401);
  });

  it('answers broken JSON with 400', async () => {
    await request(app).post('/api/auth/login').type('json').send('{').expect(400);
  });
});

describe('the user command', () => {
  it('rejects bad input and duplicates', async () => {
    await expect(addUser(admin, 'not-an-email', PASSWORD)).rejects.toThrow('Not an email');
    await expect(addUser(admin, email, 'short')).rejects.toThrow('8 to 200');
    await addUser(admin, email, PASSWORD);
    await expect(addUser(admin, 'A@example.com', PASSWORD)).rejects.toThrow('already exists');
    await expect(removeUser(admin, 'b@example.com')).rejects.toThrow('No user');
  });

  it('stores an Argon2id hash, not the password', async () => {
    await addUser(admin, email, PASSWORD);
    const user = await admin.selectFrom('users').select('password_hash').executeTakeFirstOrThrow();
    expect(user.password_hash).toMatch(/^\$argon2id\$/);
  });

  it('signs the user out everywhere when the password changes', async () => {
    const agent = await harness.signedIn(email);
    const other = await harness.signedIn('b@example.com');
    await changePassword(admin, email, 'a different password');
    await agent.get('/api/me').expect(401);
    await other.get('/api/me').expect(200);
    await login({ email, password: PASSWORD }).expect(401);
    await login({ email, password: 'a different password' }).expect(200);
  });
});
