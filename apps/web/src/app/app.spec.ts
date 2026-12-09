import { BreakpointObserver, BreakpointState } from '@angular/cdk/layout';
import { provideHttpClient, withInterceptors, HttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { BehaviorSubject } from 'rxjs';
import { routes } from './app.routes';
import { sessionInterceptor } from './auth/session.interceptor';

const ME = { email: 'reader@example.com', totalScore: 42 };

let screen: BehaviorSubject<BreakpointState>;
let server: HttpTestingController;
let harness: RouterTestingHarness;

const size = (desktop: boolean): BreakpointState => ({ matches: desktop, breakpoints: {} });

async function start(desktop = true): Promise<void> {
  screen = new BehaviorSubject(size(desktop));
  TestBed.configureTestingModule({
    providers: [
      provideRouter(routes),
      provideHttpClient(withInterceptors([sessionInterceptor])),
      provideHttpClientTesting(),
      { provide: BreakpointObserver, useValue: { observe: () => screen } },
    ],
  });
  server = TestBed.inject(HttpTestingController);
  harness = await RouterTestingHarness.create();
}

/** Waits for the request, answers it and lets the page catch up. */
async function answer(url: string, status: number, body: object | null = null): Promise<void> {
  const request = await vi.waitFor(() => server.expectOne(url));
  request.flush(body, { status, statusText: String(status) });
  await settle();
}

async function settle(): Promise<void> {
  // Not whenStable(): it would wait for requests that the test has yet to answer.
  for (let turn = 0; turn < 3; turn++) {
    await new Promise((resolve) => setTimeout(resolve));
    TestBed.tick();
  }
}

/** Answers the requests for the collection that follow signing in. */
async function collection(): Promise<void> {
  await answer('/api/words', 200, []);
  await answer('/api/phrases', 200, []);
}

/** Answers the request Practice makes when it is first shown. */
const practice = () => answer('/api/practice/next', 200, { clue: null });

/** Starts a navigation, which waits for the guard's question about the session. */
async function visit(url: string, status = 200, body: object = ME): Promise<void> {
  const navigation = TestBed.inject(Router).navigateByUrl(url);
  await answer('/api/me', status, body);
  await navigation;
  await settle();
  if (status === 200 && TestBed.inject(Router).url !== '/signin') await collection();
}

const page = () => harness.fixture.nativeElement as HTMLElement;
const url = () => TestBed.inject(Router).url;
const find = <T extends HTMLElement = HTMLElement>(selector: string) =>
  page().querySelector<T>(selector)!;
const menu = () => find('mat-sidenav');
const isOpen = () => menu().classList.contains('mat-drawer-opened');
const button = (name: string) =>
  [...page().querySelectorAll('button')].find(
    (b) => b.textContent?.trim() === name || b.getAttribute('aria-label') === name,
  )!;

async function click(element: HTMLElement): Promise<void> {
  element.click();
  await settle();
}

async function fillIn(email: string, password: string): Promise<void> {
  for (const [name, value] of Object.entries({ email, password })) {
    const input = find<HTMLInputElement>(`input[name="${name}"]`);
    input.value = value;
    input.dispatchEvent(new Event('input'));
  }
  await click(button('Sign in'));
}

beforeEach(() => localStorage.clear());
afterEach(() => server.verify());

describe('signing in', () => {
  it('asks a visitor to sign in, then returns to the view they wanted', async () => {
    await start();
    const navigation = TestBed.inject(Router).navigateByUrl('/practice');
    await answer('/api/me', 401);
    await navigation;
    await settle();
    expect(url()).toBe('/signin?returnTo=%2Fpractice');

    await fillIn('reader@example.com', 'a password');
    await answer('/api/auth/login', 200, ME);
    await collection();
    await practice();
    expect(url()).toBe('/practice');
    expect(find('h1').textContent).toBe('Practice');
  });

  it('says when the password is wrong', async () => {
    await start();
    await visit('/signin', 401);

    await fillIn('reader@example.com', 'a guess');
    await answer('/api/auth/login', 401);
    expect(find('[role="alert"]').textContent).toContain('Wrong email or password');
    expect(url()).toBe('/signin');
  });

  it('sends nothing while a field is blank', async () => {
    await start();
    await visit('/signin', 401);

    await fillIn('reader@example.com', '');
    expect(page().textContent).toContain('Enter your password');
  });

  it('skips the screen for someone already signed in', async () => {
    await start();
    await visit('/signin');
    expect(url()).toBe('/lexicon');
  });

  it('returns to sign-in when the session expires', async () => {
    await start();
    await visit('/phraseology');

    TestBed.inject(HttpClient)
      .get('/api/phrases')
      .subscribe({ error: () => undefined });
    await answer('/api/phrases', 401);
    await vi.waitFor(() => expect(url()).toBe('/signin?returnTo=%2Fphraseology'));
  });

  it('offers Retry when the server cannot be reached', async () => {
    await start();
    await visit('/practice', 502);
    expect(page().textContent).toContain('Cannot reach the server');

    await click(button('Retry'));
    await answer('/api/me', 200, ME);
    await collection();
    await practice();
    expect(page().textContent).not.toContain('Cannot reach the server');
    expect(page().textContent).toContain('Score 42');
  });
});

describe('the menu', () => {
  it('lists the views, the score and sign-out', async () => {
    await start();
    await visit('/');
    expect(url()).toBe('/lexicon');
    expect([...page().querySelectorAll('a.item')].map((a) => a.textContent?.trim())).toEqual([
      'Lexicon',
      'Phraseology',
      'Practice',
    ]);
    expect(find('a.active').getAttribute('aria-current')).toBe('page');
    expect(menu().textContent).toContain('Score 42');
    expect(button('Sign out')).toBeDefined();
  });

  it('is open on a desktop and remembers being collapsed', async () => {
    await start();
    await visit('/');
    expect(isOpen()).toBe(true);
    expect(menu().classList).not.toContain('icons-only');
    expect(button('Open menu')).toBeUndefined();

    await click(button('Collapse menu'));
    expect(menu().classList).toContain('icons-only');
    expect(localStorage.getItem('whetstone.menu')).toBe('collapsed');
  });

  it('starts collapsed when it was left that way', async () => {
    localStorage.setItem('whetstone.menu', 'collapsed');
    await start();
    await visit('/');
    expect(menu().classList).toContain('icons-only');

    await click(button('Expand menu'));
    expect(menu().classList).not.toContain('icons-only');
    expect(localStorage.getItem('whetstone.menu')).toBe('open');
  });

  it('is closed on a phone, opens from the button and closes after a choice', async () => {
    localStorage.setItem('whetstone.menu', 'collapsed');
    await start(false);
    await visit('/');
    expect(isOpen()).toBe(false);
    expect(menu().classList).not.toContain('icons-only');

    await click(button('Open menu'));
    expect(button('Open menu').getAttribute('aria-expanded')).toBe('true');

    await click(find('a[href="/practice"]'));
    await practice();
    expect(button('Open menu').getAttribute('aria-expanded')).toBe('false');
    expect(url()).toBe('/practice');
  });

  it('marks the current page to take focus when the menu opens', async () => {
    await start(false);
    await visit('/phraseology');

    const initial = [...page().querySelectorAll('[cdkfocusinitial]')];
    expect(initial.map((link) => link.getAttribute('href'))).toEqual(['/phraseology']);
  });

  it.each([
    ['a tap', 1, 'cdk-mouse-focused'],
    ['the keyboard', 0, 'cdk-keyboard-focused'],
  ])('hands focus back to its button after %s', async (_, detail, focused) => {
    await start(false);
    await visit('/');

    const opener = button('Open menu');
    opener.focus();
    opener.dispatchEvent(new MouseEvent('click', { bubbles: true, detail }));
    await settle();
    find('a[href="/practice"]').focus();
    await click(find('a[href="/practice"]'));
    await practice();

    expect(document.activeElement).toBe(opener);
    expect(opener.classList).toContain(focused);
  });

  it('closes the phone overlay when the screen changes size', async () => {
    await start(false);
    await visit('/');
    await click(button('Open menu'));

    screen.next(size(true));
    await settle();
    screen.next(size(false));
    await settle();
    expect(button('Open menu').getAttribute('aria-expanded')).toBe('false');
  });

  it('signs out', async () => {
    await start();
    await visit('/');

    await click(button('Sign out'));
    await answer('/api/auth/logout', 204);
    await vi.waitFor(() => expect(url()).toBe('/signin'));
  });

  it('stays signed in when signing out fails', async () => {
    await start();
    await visit('/');

    await click(button('Sign out'));
    await answer('/api/auth/logout', 502);
    expect(url()).toBe('/lexicon');
    expect(document.body.textContent).toContain('Could not sign out');
  });
});
