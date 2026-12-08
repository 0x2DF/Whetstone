import { BreakpointObserver } from '@angular/cdk/layout';
import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import type { Phrase, Word } from '@whetstone/shared';
import { of } from 'rxjs';
import { routes } from '../app.routes';
import { sessionInterceptor } from '../auth/session.interceptor';

const word = (id: number, name: string): Word => ({
  id,
  word: name,
  definition: `The meaning of ${name.toLowerCase()}.`,
  examples: ['One, two; three.', 'Four.'],
  synonyms: ['first', 'second'],
  starred: false,
  score: 3,
});
const WORDS = [word(1, 'Abhor'), word(2, 'Brisk'), word(3, 'Candid')];

const QUOTE: Phrase = {
  id: 9,
  type: 'quote',
  author: 'Seneca',
  phrase: 'Luck is preparation',
  interpretation: 'Meeting opportunity.',
  unverifiedAuthor: true,
  starred: false,
};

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

async function open(path: string, words = WORDS, phrases: Phrase[] = [QUOTE]): Promise<void> {
  TestBed.configureTestingModule({
    providers: [
      provideRouter(routes),
      provideHttpClient(withInterceptors([sessionInterceptor])),
      provideHttpClientTesting(),
      {
        provide: BreakpointObserver,
        useValue: { observe: () => of({ matches: true, breakpoints: {} }) },
      },
    ],
  });
  server = TestBed.inject(HttpTestingController);
  harness = await RouterTestingHarness.create();
  const navigation = TestBed.inject(Router).navigateByUrl(path);
  await answer('/api/me', 200, { email: 'reader@example.com', totalScore: 0 });
  await navigation;
  await settle();
  await answer('/api/words', 200, words);
  await answer('/api/phrases', 200, phrases);
}

const page = () => harness.fixture.nativeElement as HTMLElement;
const heading = () => page().querySelector('article h2')?.textContent?.trim();
const position = () => page().querySelector('.position')!.textContent!.trim();
const form = () => document.querySelector<HTMLElement>('app-entry-dialog');
const question = () => document.querySelector<HTMLElement>('app-discard-dialog');
const field = (name: string) =>
  form()!.querySelector<HTMLInputElement | HTMLTextAreaElement>(`[name="${name}"]`)!;
const errors = () => [...form()!.querySelectorAll('mat-error')].map((e) => e.textContent!.trim());

async function click(name: string, within: ParentNode = document.body): Promise<void> {
  [...within.querySelectorAll('button')]
    .find((b) => b.getAttribute('aria-label') === name || b.textContent?.trim() === name)!
    .click();
  await settle();
}

/** Presses a button that opens the form, which is loaded on first use. */
async function openForm(button: string): Promise<void> {
  await click(button);
  await vi.waitFor(() => expect(form()).not.toBeNull());
  await settle();
}

async function type(values: Record<string, string>): Promise<void> {
  for (const [name, value] of Object.entries(values)) {
    field(name).value = value;
    field(name).dispatchEvent(new Event('input'));
  }
  await settle();
}

async function closed(): Promise<void> {
  await vi.waitFor(() => expect(form()).toBeNull());
  await settle();
}

/** Answers the question about discarding, and waits for it to go. */
async function reply(button: 'Discard' | 'Keep editing'): Promise<void> {
  await vi.waitFor(() => expect(question()).not.toBeNull());
  await click(button, question()!);
  await vi.waitFor(() => expect(question()).toBeNull());
  await settle();
}

async function escape(): Promise<void> {
  document.body.dispatchEvent(
    new KeyboardEvent('keydown', { key: 'Escape', keyCode: 27, bubbles: true }),
  );
  await settle();
}

const NEW_WORD = { word: 'Dour', definition: 'Stern.', examples: 'A dour man.' };

beforeEach(() => {
  localStorage.clear();
  // With this the shuffle leaves the order as it came.
  vi.spyOn(Math, 'random').mockReturnValue(0.999999);
});
afterEach(async () => {
  server.verify();
  vi.restoreAllMocks();
  TestBed.resetTestingModule();
  document.querySelector('.cdk-overlay-container')?.remove();
});

describe('adding', () => {
  it('shows the new word at once, next to the one that was on screen', async () => {
    await open('/lexicon');
    await openForm('Add word');
    await type(NEW_WORD);
    await click('Save', form()!);
    const request = await answer('/api/words', 201, word(4, 'Dour'));
    expect(request.method).toBe('POST');
    expect(request.body).toEqual({ ...NEW_WORD, synonyms: '' });
    await closed();
    expect(heading()).toBe('Dour');
    expect(position()).toBe('2 of 4');
  });

  it('is offered when there is nothing yet', async () => {
    await open('/lexicon', []);
    await openForm('Add word');
    await type(NEW_WORD);
    await click('Save', form()!);
    await answer('/api/words', 201, word(4, 'Dour'));
    await closed();
    expect(heading()).toBe('Dour');
  });

  it('says which fields are blank without asking the server', async () => {
    await open('/lexicon');
    await openForm('Add word');
    await type({ word: '?!', examples: ' \n ' });
    await click('Save', form()!);
    expect(errors()).toEqual(['Needs a letter or digit', 'Required', 'Required']);
    expect(document.activeElement).toBe(field('word'));
  });

  it('says when a value is too long', async () => {
    await open('/lexicon');
    await openForm('Add word');
    await type({ ...NEW_WORD, examples: 'x'.repeat(5001) });
    await click('Save', form()!);
    expect(errors()).toEqual(['Use at most 5000 characters']);
  });

  it('links to the entry already there, even one added by someone else', async () => {
    await open('/lexicon');
    await openForm('Add word');
    await type(NEW_WORD);
    await click('Save', form()!);
    await answer('/api/words', 409, { error: 'Already in the list', id: 7 });
    expect(form()!.textContent).toContain('Already in the list');

    await click('Show it', form()!);
    await reply('Discard');
    await closed();
    await answer('/api/words', 200, [...WORDS, word(7, 'Dour')]);
    expect(heading()).toBe('Dour');
  });

  it('keeps the form when saving fails', async () => {
    await open('/lexicon');
    await openForm('Add word');
    await type(NEW_WORD);
    await click('Save', form()!);
    await answer('/api/words', 502);
    expect(form()!.textContent).toContain('Could not save');
    expect(field('word').value).toBe('Dour');
  });

  it('adds a quote', async () => {
    await open('/phraseology', WORDS, []);
    await openForm('Add phrase');
    form()!.querySelector<HTMLInputElement>('input[value="quote"]')!.click();
    await type({ author: 'Seneca', phrase: 'Be brief', interpretation: 'Say less.' });
    await click('Save', form()!);
    const request = await answer('/api/phrases', 201, { ...QUOTE, id: 10, phrase: 'Be brief' });
    expect(request.body).toEqual({
      type: 'quote',
      author: 'Seneca',
      phrase: 'Be brief',
      interpretation: 'Say less.',
    });
    await closed();
    expect(heading()).toBe('Be brief');
  });
});

describe('editing', () => {
  it('starts from the entry, unmasked, and shows the saved result', async () => {
    await open('/lexicon');
    await click('Hide word');
    await openForm('Edit');
    expect(field('word').value).toBe('Abhor');
    expect(field('definition').value).toBe('The meaning of abhor.');
    expect(field('examples').value).toBe('One, two; three.\nFour.');
    expect(field('synonyms').value).toBe('first; second');

    await type({ definition: 'To hate.' });
    await click('Save', form()!);
    const request = await answer('/api/words/1', 200, { ...WORDS[0]!, definition: 'To hate.' });
    expect(request.method).toBe('PUT');
    await closed();
    expect(page().querySelector('article')!.textContent).toContain('To hate.');
    expect(position()).toBe('1 of 3');
  });

  it('is offered beside an unverified author', async () => {
    await open('/phraseology');
    await openForm('Edit');
    await type({ author: 'Seneca the Younger' });
    await click('Save', form()!);
    await answer('/api/phrases/9', 200, {
      ...QUOTE,
      author: 'Seneca the Younger',
      unverifiedAuthor: false,
    });
    await closed();
    expect(page().textContent).toContain('Seneca the Younger');
    expect(page().textContent).not.toContain('Author unverified');
  });

  it('reloads when the entry has been removed', async () => {
    await open('/lexicon');
    await openForm('Edit');
    await type({ definition: 'To hate.' });
    await click('Save', form()!);
    await answer('/api/words/1', 404);
    await answer('/api/words', 200, WORDS.slice(1));
    await closed();
    expect(heading()).toBe('Brisk');
    expect(document.body.textContent).toContain('That entry was removed');
  });
});

describe('leaving the form', () => {
  it('closes at once when nothing was changed', async () => {
    await open('/lexicon');
    await openForm('Edit');
    await click('Cancel', form()!);
    await closed();
    expect(question()).toBeNull();
  });

  it('asks first when something would be lost', async () => {
    await open('/lexicon');
    await openForm('Add word');
    await type({ word: 'Dour' });

    await escape();
    expect(question()).not.toBeNull();
    await reply('Keep editing');
    expect(field('word').value).toBe('Dour');

    await click('Cancel', form()!);
    await reply('Discard');
    await closed();
  });

  it('asks before the back button leaves the view', async () => {
    await open('/lexicon');
    await openForm('Add word');
    await type({ word: 'Dour' });
    const router = TestBed.inject(Router);

    const stay = router.navigateByUrl('/phraseology');
    await settle();
    await reply('Keep editing');
    expect(await stay).toBe(false);
    expect(router.url).toBe('/lexicon');
    expect(form()).not.toBeNull();

    const leave = router.navigateByUrl('/phraseology');
    await settle();
    await reply('Discard');
    expect(await leave).toBe(true);
    await closed();
  });

  it('goes to sign-in without asking when the session has ended', async () => {
    await open('/lexicon');
    await openForm('Add word');
    await type(NEW_WORD);
    await click('Save', form()!);
    await answer('/api/words', 401);
    await vi.waitFor(() => expect(TestBed.inject(Router).url).toBe('/signin'));
    await closed();
    expect(question()).toBeNull();
  });

  it('leaves the entry behind it alone', async () => {
    await open('/lexicon');
    await openForm('Edit');
    document.body.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true }));
    await settle();
    expect(heading()).toBe('Abhor');
  });
});
