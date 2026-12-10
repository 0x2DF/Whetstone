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

const ME = { email: 'reader@example.com', totalScore: 0 };

const word = (id: number, name: string, starred = false): Word => ({
  id,
  word: name,
  definition: `The meaning of ${name.toLowerCase()}.`,
  examples: [`A sentence with ${name.toLowerCase()} in it.`],
  synonyms: [],
  starred,
  score: id,
});
const WORDS = [word(1, 'Abhor'), word(2, 'Brisk', true), word(3, 'Candid'), word(4, 'Dour', true)];

const QUOTE: Phrase = {
  id: 9,
  type: 'quote',
  author: 'Seneca',
  phrase: 'Luck is preparation',
  interpretation: 'Said of luck is preparation meeting opportunity.',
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

async function answer(url: string, status: number, body: object | null = null): Promise<void> {
  const request = await vi.waitFor(() => server.expectOne(url));
  request.flush(body, { status, statusText: String(status) });
  await settle();
}

/** Opens a view as a signed-in user, with the collection in the order given. */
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
  await answer('/api/me', 200, ME);
  await navigation;
  await settle();
  await answer('/api/words', 200, words);
  await answer('/api/phrases', 200, phrases);
}

const page = () => harness.fixture.nativeElement as HTMLElement;
const heading = () => page().querySelector('h2')?.textContent?.trim();
const entry = () => page().querySelector('article')!.textContent!;
const position = () => page().querySelector('.position')!.textContent!.trim();
const button = (name: string) =>
  [...page().querySelectorAll('button')].find(
    (b) => b.getAttribute('aria-label') === name || b.textContent?.trim() === name,
  )!;

async function click(name: string): Promise<void> {
  button(name).click();
  await settle();
}

async function press(key: string, target: EventTarget = document.body, init = {}): Promise<void> {
  target.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, ...init }));
  await settle();
}

async function swipe(fromX: number, toX: number, down = 0): Promise<void> {
  const stage = page().querySelector('.stage')!;
  const at = (type: string, list: string, x: number, y: number) => {
    const event = new Event(type, { bubbles: true });
    Object.defineProperty(event, list, { value: [{ clientX: x, clientY: y }] });
    stage.dispatchEvent(event);
  };
  at('touchstart', 'touches', fromX, 300);
  at('touchend', 'changedTouches', toX, 300 + down);
  await settle();
}

beforeEach(() => {
  localStorage.clear();
  // With this the shuffle leaves the order as it came.
  vi.spyOn(Math, 'random').mockReturnValue(0.999999);
});
afterEach(() => {
  server.verify();
  vi.restoreAllMocks();
});

describe('moving between words', () => {
  it('shows one word with its score and position, and wraps at both ends', async () => {
    await open('/lexicon');
    expect(heading()).toBe('Abhor');
    expect(entry()).toContain('Score 1');
    expect(position()).toBe('1 of 4');
    expect(entry()).not.toContain('Synonyms');

    await click('Previous');
    expect(heading()).toBe('Dour');
    await click('Next');
    expect(heading()).toBe('Abhor');
  });

  it('follows the arrow keys, but not while typing or with a modifier', async () => {
    await open('/lexicon');
    await press('ArrowRight');
    expect(heading()).toBe('Brisk');
    await press('ArrowLeft');
    expect(heading()).toBe('Abhor');

    await press('ArrowRight', page().querySelector('input')!);
    await press('ArrowRight', document.body, { altKey: true });
    await press('s', document.body, { ctrlKey: true });
    expect(heading()).toBe('Abhor');
  });

  it('goes to the search box on /', async () => {
    await open('/lexicon');
    await press('/');
    expect(document.activeElement).toBe(page().querySelector('input'));
  });

  it('follows a swipe, leaving the edges and scrolling alone', async () => {
    await open('/lexicon');
    await swipe(500, 300);
    expect(heading()).toBe('Brisk');
    await swipe(300, 500);
    expect(heading()).toBe('Abhor');

    await swipe(10, 300);
    await swipe(500, 300, 200);
    await swipe(500, 470);
    expect(heading()).toBe('Abhor');
  });

  it('reshuffles on demand', async () => {
    await open('/lexicon');
    vi.mocked(Math.random).mockReturnValue(0);
    await click('Shuffle');
    expect(heading()).toBe('Brisk');
    expect(position()).toBe('1 of 4');
  });

  it('keeps the place when you leave the view and come back', async () => {
    await open('/lexicon');
    await click('Next');
    await TestBed.inject(Router).navigateByUrl('/phraseology');
    await settle();
    await TestBed.inject(Router).navigateByUrl('/lexicon');
    await settle();
    expect(heading()).toBe('Brisk');
  });
});

describe('priority only', () => {
  it('moves among starred words and is remembered', async () => {
    await open('/lexicon');
    await click('Priority');
    expect(heading()).toBe('Brisk');
    expect(position()).toBe('1 of 2');
    await click('Next');
    expect(heading()).toBe('Dour');
    await click('Next');
    expect(heading()).toBe('Brisk');
    expect(JSON.parse(localStorage.getItem('whetstone.filters.words')!).priorityOnly).toBe(true);
  });

  it('starts as it was left', async () => {
    localStorage.setItem('whetstone.filters.words', '{"priorityOnly":true}');
    await open('/lexicon');
    expect(heading()).toBe('Brisk');
    expect(button('Priority').getAttribute('aria-pressed')).toBe('true');
  });

  it('keeps an unstarred word on screen until you move', async () => {
    await open('/lexicon');
    await click('Priority');
    await click('Star');
    await answer('/api/words/2/star', 204);
    expect(heading()).toBe('Brisk');
    expect(position()).toBe('Not starred');
    await click('Next');
    expect(heading()).toBe('Dour');
  });

  it('shows a word picked from search although it is not starred', async () => {
    await open('/lexicon');
    await click('Priority');

    const box = page().querySelector('input')!;
    box.dispatchEvent(new Event('focusin'));
    box.value = 'candid';
    box.dispatchEvent(new Event('input'));
    await settle();
    const option = document.querySelector<HTMLElement>('mat-option')!;
    expect(option.querySelector('mark')!.textContent).toBe('Candid');
    option.click();
    await settle();

    expect(heading()).toBe('Candid');
    expect(position()).toBe('Not starred');
    expect(box.value).toBe('');
    expect(document.activeElement).not.toBe(box);
    await click('Next');
    expect(heading()).toBe('Dour');
  });

  it('says when nothing is starred and offers every word again', async () => {
    await open('/lexicon', [word(1, 'Abhor')]);
    await click('Priority');
    expect(page().textContent).toContain('Nothing starred yet');
    await click('Show all words');
    expect(heading()).toBe('Abhor');
  });
});

describe('hiding and revealing', () => {
  it('masks a hidden word everywhere until it is revealed, for that visit only', async () => {
    await open('/lexicon');
    await click('Hide word');
    expect(heading()).toBeUndefined();
    expect(entry()).not.toMatch(/abhor/i);
    expect(entry()).toContain('The meaning of _____.');

    await click('Reveal word');
    expect(heading()).toBe('Abhor');
    expect(entry()).toContain('The meaning of abhor.');

    await click('Next');
    await click('Previous');
    expect(heading()).toBeUndefined();
  });

  it('hides the definition and reveals it', async () => {
    await open('/lexicon');
    await click('Hide definition');
    expect(entry()).not.toContain('The meaning of');
    await click('Reveal definition');
    expect(entry()).toContain('The meaning of abhor.');
    await click('Hide definition');
    expect(entry()).toContain('The meaning of abhor.');
  });
});

describe('pronunciation', () => {
  const speak = vi.fn();

  beforeEach(() => {
    speak.mockReset();
    vi.stubGlobal('speechSynthesis', { cancel: () => {}, speak });
    vi.stubGlobal(
      'SpeechSynthesisUtterance',
      class {
        constructor(readonly text: string) {}
      },
    );
  });
  afterEach(() => vi.unstubAllGlobals());

  it('reads the word on screen', async () => {
    await open('/lexicon');
    await click('Next');
    await click('Pronounce');
    expect(speak).toHaveBeenCalledTimes(1);
    expect(speak.mock.calls[0]![0].text).toBe('Brisk');
  });

  it('is not offered while the word is hidden', async () => {
    await open('/lexicon');
    await click('Hide word');
    expect(button('Pronounce')).toBeUndefined();
    await click('Reveal word');
    expect(button('Pronounce')).toBeDefined();
  });

  it('says when the word cannot be played', async () => {
    speak.mockImplementation((utterance) => utterance.onerror({ error: 'synthesis-failed' }));
    await open('/lexicon');
    await click('Pronounce');
    expect(document.body.textContent).toContain('Could not play the word');
  });

  it('has no button where the browser cannot speak', async () => {
    vi.unstubAllGlobals();
    await open('/lexicon');
    expect(button('Pronounce')).toBeUndefined();
  });
});

describe('stars', () => {
  it('stars with the button and the s key', async () => {
    await open('/lexicon');
    await press('s');
    expect(button('Star').getAttribute('aria-pressed')).toBe('true');
    const request = server.expectOne('/api/words/1/star');
    expect(request.request.body).toEqual({ starred: true });

    // A second press waits for the first answer.
    await press('s');
    server.expectNone('/api/words/1/star');
    request.flush(null, { status: 204, statusText: 'No Content' });
    await settle();
  });

  it('puts the star back when it cannot be saved', async () => {
    await open('/lexicon');
    await click('Star');
    await answer('/api/words/1/star', 502);
    expect(button('Star').getAttribute('aria-pressed')).toBe('false');
    expect(document.body.textContent).toContain('Could not save the star');
  });

  it('reloads when the word has been removed, and carries on from its place', async () => {
    await open('/lexicon');
    await click('Next');
    await click('Star');
    await answer('/api/words/2/star', 404);
    await answer(
      '/api/words',
      200,
      WORDS.filter((w) => w.id !== 2),
    );
    expect(document.body.textContent).toContain('That entry was removed');
    expect(heading()).toBe('Candid');
    expect(position()).toBe('2 of 3');
  });

  it('does not carry one user’s stars over to the next', async () => {
    await open('/lexicon', [word(1, 'Abhor', true)]);
    await click('Sign out');
    await answer('/api/auth/logout', 204);
    await vi.waitFor(() => expect(TestBed.inject(Router).url).toBe('/signin'));
    await settle();

    for (const [name, value] of Object.entries({ email: 'other@example.com', password: 'x' })) {
      const input = page().querySelector<HTMLInputElement>(`input[name="${name}"]`)!;
      input.value = value;
      input.dispatchEvent(new Event('input'));
    }
    await click('Sign in');
    await answer('/api/auth/login', 200, ME);
    expect(page().querySelector('h2')).toBeNull();
    await answer('/api/words', 200, [word(1, 'Abhor', false)]);
    await answer('/api/phrases', 200, []);
    expect(button('Star').getAttribute('aria-pressed')).toBe('false');
  });
});

describe('Phraseology', () => {
  it('shows the author, the quote mark and confirms an unverified author', async () => {
    await open('/phraseology');
    expect(heading()).toBe('Luck is preparation');
    expect(entry()).toContain('Seneca');
    expect(entry()).toContain('Quote');
    expect(entry()).toContain('Author unverified');

    await click('Confirm');
    await answer('/api/phrases/9/confirm-author', 200, { ...QUOTE, unverifiedAuthor: false });
    expect(entry()).not.toContain('Author unverified');
  });

  it('says Unknown and masks a hidden phrase', async () => {
    await open('/phraseology', WORDS, [{ ...QUOTE, author: '', unverifiedAuthor: false }]);
    expect(entry()).toContain('Unknown');
    await click('Hide phrase');
    expect(entry()).toContain('Said of _____ meeting opportunity.');
  });
});

describe('without entries', () => {
  it('says there are none', async () => {
    await open('/lexicon', []);
    expect(page().textContent).toContain('No words yet');
  });

  it('offers Retry when the list cannot be loaded', async () => {
    await open('/phraseology', WORDS, []);
    expect(page().textContent).toContain('No phrases yet');
    TestBed.resetTestingModule();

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
    const navigation = TestBed.inject(Router).navigateByUrl('/lexicon');
    await answer('/api/me', 200, ME);
    await navigation;
    await settle();
    await answer('/api/words', 502);
    await answer('/api/phrases', 200, []);
    expect(page().textContent).toContain('Could not load the words');

    await click('Retry');
    await answer('/api/words', 200, WORDS);
    expect(heading()).toBe('Abhor');
  });
});
