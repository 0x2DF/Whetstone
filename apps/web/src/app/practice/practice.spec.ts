import { BreakpointObserver } from '@angular/cdk/layout';
import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import type { CheckResult, Clue, Word } from '@whetstone/shared';
import { of } from 'rxjs';
import { routes } from '../app.routes';
import { sessionInterceptor } from '../auth/session.interceptor';

const CLUE: Clue = {
  id: 1,
  definition: 'To regard with horror.',
  examples: ['I _____ traffic jams.'],
  synonyms: ['detest', 'loathe'],
  score: 3,
};
const WORD: Word = {
  id: 1,
  word: 'Abhor',
  definition: CLUE.definition,
  examples: ['I abhor traffic jams.'],
  synonyms: CLUE.synonyms,
  starred: false,
  score: 3,
};
const WRONG: CheckResult = { correct: false, answer: 'Abhor', wordScore: 2, totalScore: 41 };
const RIGHT: CheckResult = { correct: true, answer: 'Abhor', wordScore: 4, totalScore: 43 };

let server: HttpTestingController;
let harness: RouterTestingHarness;

async function settle(): Promise<void> {
  for (let turn = 0; turn < 3; turn++) {
    await new Promise((resolve) => setTimeout(resolve));
    TestBed.tick();
  }
}

async function answer(url: string, status: number, body: object | null = null) {
  const request = await vi.waitFor(() => server.expectOne(url));
  request.flush(body, { status, statusText: String(status) });
  await settle();
  return request.request;
}

async function open(clue: Clue | null = CLUE, desktop = true): Promise<void> {
  TestBed.configureTestingModule({
    providers: [
      provideRouter(routes),
      provideHttpClient(withInterceptors([sessionInterceptor])),
      provideHttpClientTesting(),
      {
        provide: BreakpointObserver,
        useValue: { observe: () => of({ matches: desktop, breakpoints: {} }) },
      },
    ],
  });
  server = TestBed.inject(HttpTestingController);
  harness = await RouterTestingHarness.create();
  const navigation = TestBed.inject(Router).navigateByUrl('/practice');
  await answer('/api/me', 200, { email: 'reader@example.com', totalScore: 42 });
  await navigation;
  await settle();
  await answer('/api/words', 200, [WORD]);
  await answer('/api/phrases', 200, []);
  await answer('/api/practice/next', 200, { clue });
}

const page = () => harness.fixture.nativeElement as HTMLElement;
const view = () => page().querySelector('app-practice')!.textContent!.replace(/\s+/g, ' ');
const box = () => page().querySelector<HTMLInputElement>('input[name="answer"]')!;
const button = (name: string) =>
  [...page().querySelectorAll('button')].find((b) => b.textContent?.trim() === name);

async function type(value: string): Promise<void> {
  box().value = value;
  box().dispatchEvent(new Event('input'));
  await settle();
}

async function click(name: string): Promise<void> {
  button(name)!.click();
  await settle();
}

async function go(url: string): Promise<void> {
  await TestBed.inject(Router).navigateByUrl(url);
  await settle();
}

afterEach(() => server.verify());

describe('asking', () => {
  it('shows the clues and a box that suggests nothing, with no way to skip', async () => {
    await open();
    expect(view()).toContain('Score 3');
    expect(view()).toContain('I _____ traffic jams.');
    expect(view()).toContain('detest · loathe');
    expect(view()).not.toMatch(/abhor/i);
    for (const [name, value] of Object.entries({
      autocomplete: 'off',
      autocapitalize: 'off',
      autocorrect: 'off',
      spellcheck: 'false',
    })) {
      expect(box().getAttribute(name)).toBe(value);
    }
    expect(button('Next ›')).toBeUndefined();
  });

  it('starts in the box on a desktop but not on a phone', async () => {
    await open();
    expect(document.activeElement).toBe(box());
    TestBed.resetTestingModule();
    await open(CLUE, false);
    expect(document.activeElement).not.toBe(box());
  });

  it('keeps the word and what was typed while you look elsewhere', async () => {
    await open();
    await type('abh');
    await go('/lexicon');
    await go('/practice');
    server.expectNone('/api/practice/next');
    expect(box().value).toBe('abh');
  });

  it('says when there are no words, and looks again on the next visit', async () => {
    await open(null);
    expect(view()).toContain('Add some words to practise');
    await go('/lexicon');
    await go('/practice');
    await answer('/api/practice/next', 200, { clue: CLUE });
    expect(box()).not.toBeNull();
  });

  it('offers Retry when no word can be fetched', async () => {
    await open();
    await type('abhor');
    await click('Check');
    await answer('/api/practice/check', 200, RIGHT);
    await click('Next ›');
    await answer('/api/practice/next', 502);
    expect(view()).toContain('Could not load a word');
    await click('Retry');
    await answer('/api/practice/next', 200, { clue: CLUE });
    expect(box().value).toBe('');
  });
});

describe('checking', () => {
  it('shows a wrong answer and updates both scores', async () => {
    await open();
    await type('abbhor');
    await click('Check');
    // A second press while the first is on its way sends nothing.
    expect(button('Check')!.disabled).toBe(true);
    box().form!.dispatchEvent(new Event('submit'));
    const request = await answer('/api/practice/check', 200, WRONG);
    expect(request.body).toEqual({ id: 1, answer: 'abbhor' });

    expect(view()).toContain('Not quite');
    expect(view()).toContain('You typed:abbhor');
    expect(view()).toContain('Answer:Abhor');
    expect(view()).toContain('Word score 2 · Total 41');
    expect(page().querySelector('nav')!.textContent).toContain('Score 41');
    expect(document.activeElement).toBe(button('Next ›'));

    await go('/lexicon');
    expect(page().querySelector('article')!.textContent).toContain('Score 2');
    await go('/practice');
    expect(view()).toContain('Not quite');
  });

  it('shows a right answer', async () => {
    await open();
    await type('abhor');
    await click('Check');
    await answer('/api/practice/check', 200, RIGHT);
    expect(view()).toContain('Correct');
    expect(view()).not.toContain('You typed');
    expect(view()).toContain('Answer:Abhor');
  });

  it('counts an empty box as an answer', async () => {
    await open();
    await click('Check');
    const request = await answer('/api/practice/check', 200, WRONG);
    expect(request.body).toEqual({ id: 1, answer: '' });
    expect(view()).toContain('You typed:Nothing');
  });

  it('moves on with Enter, but not with a held key', async () => {
    await open();
    await click('Check');
    await answer('/api/practice/check', 200, WRONG);

    const held = new KeyboardEvent('keydown', {
      key: 'Enter',
      repeat: true,
      bubbles: true,
      cancelable: true,
    });
    button('Next ›')!.dispatchEvent(held);
    expect(held.defaultPrevented).toBe(true);

    document.body.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
    await settle();
    await answer('/api/practice/next', 200, { clue: CLUE });
    expect(box()).not.toBeNull();
  });

  it('keeps the answer when it cannot be checked', async () => {
    await open();
    await type('abhor');
    await click('Check');
    await answer('/api/practice/check', 502);
    expect(box().value).toBe('abhor');
    expect(button('Check')!.disabled).toBe(false);
    expect(document.body.textContent).toContain('Could not check the answer');
  });

  it('draws another word when this one has been removed', async () => {
    await open();
    await click('Check');
    await answer('/api/practice/check', 404);
    await answer('/api/words', 200, []);
    await answer('/api/practice/next', 200, { clue: null });
    expect(view()).toContain('Add some words to practise');
    expect(document.body.textContent).toContain('That entry was removed');
  });
});
