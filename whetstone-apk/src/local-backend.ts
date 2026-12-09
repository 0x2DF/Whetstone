import {
  HttpBackend,
  HttpErrorResponse,
  HttpEvent,
  HttpHeaders,
  HttpRequest,
  HttpResponse,
} from '@angular/common/http';
import { Injectable } from '@angular/core';
import {
  checkSchema,
  entryIdSchema,
  mask,
  matchKey,
  phraseEditSchema,
  phraseInputSchema,
  starSchema,
  wordInputSchema,
  type CheckResult,
  type Me,
  type NextClue,
} from '@whetstone/shared';
import { defer, from, Observable } from 'rxjs';
import type * as z from 'zod';
import { load, nextId, save, State, StoredWord, toPhrase, toWord } from './store';

const MAX_TOTAL = 2147483647;

class ApiError extends Error {
  constructor(
    readonly status: number,
    message: string,
    readonly details: Record<string, unknown> = {},
  ) {
    super(message);
  }
}

const notFound = () => new ApiError(404, 'That entry was removed');

function parse<T extends z.ZodType>(schema: T, body: unknown): z.output<T> {
  const result = schema.safeParse(body ?? {});
  if (result.success) return result.data;
  const fields: Record<string, string> = {};
  for (const issue of result.error.issues) fields[issue.path.join('.')] ??= issue.message;
  throw new ApiError(400, 'Validation failed', { fields });
}

function entryId(text: string): number {
  const result = entryIdSchema.safeParse(Number(text));
  if (!result.success) throw notFound();
  return result.data;
}

const clamp = (value: number, low: number, high: number) => Math.min(Math.max(value, low), high);

/**
 * Answers the app's `/api` requests on the phone, with the same rules and replies as the
 * home server, so the web app runs unchanged. There is one user and no sign-in.
 */
@Injectable()
export class LocalBackend extends HttpBackend {
  handle(request: HttpRequest<unknown>): Observable<HttpEvent<unknown>> {
    return defer(() => from(this.answer(request)));
  }

  private async answer(request: HttpRequest<unknown>): Promise<HttpEvent<unknown>> {
    const url = request.url.replace(/[?#].*$/, '');
    try {
      const state = await load();
      const { status, body } = this.route(state, request.method, url, request.body);
      if (request.method !== 'GET') save();
      return new HttpResponse({ status, body, url, headers: new HttpHeaders() });
    } catch (error) {
      if (error instanceof ApiError) {
        throw new HttpErrorResponse({
          status: error.status,
          error: { error: error.message, ...error.details },
          url,
        });
      }
      console.error(error);
      throw new HttpErrorResponse({ status: 500, error: { error: 'Something went wrong' }, url });
    }
  }

  private route(
    state: State,
    method: string,
    url: string,
    body: unknown,
  ): { status: number; body: unknown } {
    const ok = (value: unknown, status = 200) => ({ status, body: value });
    const me = (): Me => ({ email: state.email, totalScore: state.totalScore });
    let m: RegExpMatchArray | null;

    if (method === 'GET' && url === '/api/me') return ok(me());
    // Kept for completeness: the sign-out button is hidden in this build.
    if (method === 'POST' && url === '/api/auth/login') return ok(me());
    if (method === 'POST' && url === '/api/auth/logout') return ok(null, 204);

    if (url === '/api/words') {
      if (method === 'GET') return ok(state.words.map(toWord));
      if (method === 'POST') return ok(this.saveWord(state, parse(wordInputSchema, body)), 201);
    }
    if ((m = url.match(/^\/api\/words\/([^/]+)$/)) && method === 'PUT') {
      return ok(this.saveWord(state, parse(wordInputSchema, body), entryId(m[1]!)));
    }
    if ((m = url.match(/^\/api\/words\/([^/]+)\/star$/)) && method === 'PUT') {
      const id = entryId(m[1]!);
      const { starred } = parse(starSchema, body);
      this.word(state, id).starred = starred;
      return ok(null, 204);
    }

    if (url === '/api/phrases') {
      if (method === 'GET') return ok(state.phrases.map(toPhrase));
      if (method === 'POST') return ok(this.addPhrase(state, parse(phraseInputSchema, body)), 201);
    }
    if ((m = url.match(/^\/api\/phrases\/([^/]+)$/)) && method === 'PUT') {
      return ok(this.editPhrase(state, entryId(m[1]!), parse(phraseEditSchema, body)));
    }
    if ((m = url.match(/^\/api\/phrases\/([^/]+)\/star$/)) && method === 'PUT') {
      const id = entryId(m[1]!);
      const { starred } = parse(starSchema, body);
      this.phrase(state, id).starred = starred;
      return ok(null, 204);
    }
    if ((m = url.match(/^\/api\/phrases\/([^/]+)\/confirm-author$/)) && method === 'POST') {
      const phrase = this.phrase(state, entryId(m[1]!));
      phrase.unverified_author = false;
      return ok(toPhrase(phrase));
    }

    if (method === 'GET' && url === '/api/practice/next') return ok(this.nextClue(state));
    if (method === 'POST' && url === '/api/practice/check') {
      return ok(this.check(state, parse(checkSchema, body)));
    }
    if (method === 'GET' && url === '/api/health') return ok({ status: 'ok' });

    throw new ApiError(404, 'Not found');
  }

  private word(state: State, id: number): StoredWord {
    const found = state.words.find((word) => word.id === id);
    if (!found) throw notFound();
    return found;
  }

  private phrase(state: State, id: number) {
    const found = state.phrases.find((phrase) => phrase.id === id);
    if (!found) throw notFound();
    return found;
  }

  private saveWord(state: State, input: z.output<typeof wordInputSchema>, id?: number) {
    const key = matchKey(input.word);
    const clash = state.words.find((word) => word.word_key === key && word.id !== id);
    if (clash) throw new ApiError(409, 'Already in the list', { id: clash.id });
    const values = {
      word: input.word,
      definition: input.definition,
      examples: input.examples.join('\n'),
      synonyms: input.synonyms.join('; '),
      word_key: key,
    };
    if (id !== undefined) {
      const word = this.word(state, id);
      Object.assign(word, values);
      return toWord(word);
    }
    const word: StoredWord = {
      id: nextId(state.words),
      ...values,
      starred: false,
      score: 0,
      last_practiced: null,
    };
    state.words.push(word);
    return toWord(word);
  }

  private phraseClash(state: State, key: string, id?: number): void {
    const clash = state.phrases.find((phrase) => phrase.phrase_key === key && phrase.id !== id);
    if (clash) throw new ApiError(409, 'Already in the list', { id: clash.id });
  }

  private addPhrase(state: State, input: z.output<typeof phraseInputSchema>) {
    const phrase_key = matchKey(input.phrase);
    this.phraseClash(state, phrase_key);
    const phrase = {
      id: nextId(state.phrases),
      type: input.type,
      author: input.author,
      phrase: input.phrase,
      interpretation: input.interpretation,
      unverified_author: input.unverifiedAuthor,
      phrase_key,
      starred: false,
    };
    state.phrases.push(phrase);
    return toPhrase(phrase);
  }

  private editPhrase(state: State, id: number, input: z.output<typeof phraseEditSchema>) {
    const phrase_key = matchKey(input.phrase);
    this.phraseClash(state, phrase_key, id);
    const phrase = this.phrase(state, id);
    // A new author is no longer unverified.
    phrase.unverified_author = phrase.unverified_author && phrase.author === input.author;
    Object.assign(phrase, {
      type: input.type,
      author: input.author,
      phrase: input.phrase,
      interpretation: input.interpretation,
      phrase_key,
    });
    return toPhrase(phrase);
  }

  /** A weighted random draw: a word with score s has weight 1 / (1 + s). */
  private nextClue(state: State): NextClue {
    let drawn: StoredWord | undefined;
    let best = Infinity;
    for (const word of state.words) {
      const rank = -Math.log(1 - Math.random()) * (1 + word.score);
      if (rank < best) {
        best = rank;
        drawn = word;
      }
    }
    if (!drawn) return { clue: null };
    const word = toWord(drawn);
    const hide = (text: string) => mask(text, word.word);
    // Built field by field, so the word itself can never ride along.
    return {
      clue: {
        id: word.id,
        definition: hide(word.definition),
        examples: word.examples.map(hide),
        synonyms: word.synonyms.map(hide),
        score: word.score,
      },
    };
  }

  private check(state: State, { id, answer }: z.output<typeof checkSchema>): CheckResult {
    const word = this.word(state, id);
    const correct = matchKey(answer) === word.word_key;
    const delta = correct ? 1 : -1;
    word.score = clamp(word.score + delta, 0, 100);
    word.last_practiced = new Date().toISOString();
    state.totalScore = clamp(state.totalScore + delta, 0, MAX_TOTAL);
    return { correct, answer: word.word, wordScore: word.score, totalScore: state.totalScore };
  }
}
