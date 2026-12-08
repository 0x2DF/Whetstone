import { createInterface } from 'node:readline';
import { Writable } from 'node:stream';

export interface PromptOptions {
  input: NodeJS.ReadableStream;
  output: NodeJS.WritableStream;
  terminal: boolean;
  timeoutMs: number;
}

/** Asks questions one line at a time. A hidden answer is not shown as it is typed. */
export function createPrompt({ input, output, terminal, timeoutMs }: PromptOptions) {
  let muted = false;
  const echo = new Writable({
    write(chunk, _encoding, done) {
      if (!muted) output.write(chunk);
      done();
    },
  });
  // One reader for the whole run, so no input is lost between questions.
  const reader = createInterface({ input, output: echo, terminal });
  const lines = reader[Symbol.asyncIterator]();

  return {
    async ask(question: string, hidden = false): Promise<string> {
      output.write(question);
      muted = hidden;
      // A closed terminal is not noticed from inside a container, so waiting must end by itself.
      const timer = setTimeout(() => reader.close(), timeoutMs);
      const { value, done } = await lines.next();
      clearTimeout(timer);
      muted = false;
      if (hidden) output.write('\n');
      if (done) throw new Error('No answer given');
      return value;
    },
    close: () => reader.close(),
  };
}
