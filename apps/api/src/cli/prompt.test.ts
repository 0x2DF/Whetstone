import { PassThrough } from 'node:stream';
import { describe, expect, it } from 'vitest';
import { createPrompt } from './prompt.js';

function setUp(timeoutMs: number) {
  const input = new PassThrough();
  const output = new PassThrough();
  let shown = '';
  output.on('data', (chunk) => (shown += chunk));
  const prompt = createPrompt({ input, output, terminal: true, timeoutMs });
  return { input, prompt, shown: () => shown };
}

describe('prompt', () => {
  it('returns each answer and never shows a hidden one', async () => {
    const { input, prompt, shown } = setUp(1000);
    const first = prompt.ask('Password: ', true);
    input.write('secret-one\r');
    expect(await first).toBe('secret-one');
    const second = prompt.ask('Again: ', true);
    input.write('secret-two\r');
    expect(await second).toBe('secret-two');
    expect(shown()).toContain('Password: ');
    expect(shown()).not.toContain('secret');
    prompt.close();
  });

  it('gives up when nobody answers', async () => {
    const { prompt } = setUp(50);
    await expect(prompt.ask('Password: ', true)).rejects.toThrow('No answer given');
  });
});
