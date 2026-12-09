import { BreakpointObserver } from '@angular/cdk/layout';
import {
  afterRenderEffect,
  Component,
  computed,
  effect,
  inject,
  linkedSignal,
  signal,
  untracked,
  viewChild,
} from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { MatButtonModule } from '@angular/material/button';
import { MatSidenav, MatSidenavContainer, MatSidenavModule } from '@angular/material/sidenav';
import { MatSnackBar } from '@angular/material/snack-bar';
import { NavigationEnd, Router, RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { filter, map } from 'rxjs';
import { Auth } from '../auth/auth';
import { signInUrl } from '../auth/sign-in-redirect';
import { Phrases, Words } from '../entries/decks';
import { Editor } from '../entries/editor';
import { PAGES } from '../pages';
import { PracticeState } from '../practice/practice-state';
import { Icon } from './icon';
import { rememberCollapsed, wasCollapsed } from './menu-memory';

export const DESKTOP = '(min-width: 840px)';

/** The frame around every signed-in view: the menu and the page heading. */
@Component({
  selector: 'app-shell',
  imports: [Icon, MatButtonModule, MatSidenavModule, RouterLink, RouterLinkActive, RouterOutlet],
  providers: [Words, Phrases, PracticeState],
  templateUrl: './shell.html',
  styleUrl: './shell.scss',
})
export class Shell {
  protected readonly auth = inject(Auth);
  private readonly router = inject(Router);
  private readonly snackBar = inject(MatSnackBar);
  private readonly words = inject(Words);
  private readonly phrases = inject(Phrases);
  private readonly editor = inject(Editor);

  protected readonly pages = PAGES;

  protected readonly desktop = toSignal(
    inject(BreakpointObserver)
      .observe(DESKTOP)
      .pipe(map((state) => state.matches)),
    { requireSync: true },
  );

  private readonly collapsed = signal(wasCollapsed());
  /** Only a wide screen has the icon strip; the phone overlay is always full. */
  protected readonly iconsOnly = computed(() => this.desktop() && this.collapsed());
  /** The phone overlay. It starts closed, also after the screen changes size. */
  protected readonly overlayOpen = linkedSignal({
    source: this.desktop,
    computation: () => false,
  });

  private readonly url = toSignal(
    this.router.events.pipe(
      filter((event) => event instanceof NavigationEnd),
      map((event) => event.urlAfterRedirects),
    ),
    { initialValue: this.router.url },
  );
  private readonly page = computed(() =>
    PAGES.find((page) => this.url().startsWith(`/${page.path}`)),
  );
  protected readonly heading = computed(() => this.page()?.label);
  /** What the button beside the heading adds, once the view has its list. */
  protected readonly adds = computed(() => {
    const path = this.page()?.path;
    if (path === 'lexicon' && this.words.state() === 'ready') return 'word';
    if (path === 'phraseology' && this.phrases.state() === 'ready') return 'phrase';
    return null;
  });

  protected readonly score = computed(() => this.auth.me()?.totalScore);
  /** Short enough for the icon strip even at the largest score. */
  protected readonly shortScore = computed(() =>
    new Intl.NumberFormat('en', { notation: 'compact' }).format(this.score() ?? 0),
  );

  private readonly container = viewChild.required(MatSidenavContainer);

  constructor() {
    // The whole collection is fetched as soon as someone is known to be signed in.
    effect(() => {
      if (!this.auth.me()) return;
      untracked(() => {
        this.words.ensureLoaded();
        this.phrases.ensureLoaded();
      });
    });

    // Material does not notice by itself that the menu changed width.
    afterRenderEffect(() => {
      this.iconsOnly();
      this.container().updateContentMargins();
    });
  }

  protected openMenu(menu: MatSidenav, click: MouseEvent): void {
    // The menu hands focus back to its button the way it was opened. Without being told, it
    // highlights the button even after a tap. A click from the keyboard has no click count.
    void menu.open(click.detail === 0 ? 'keyboard' : 'mouse');
    this.overlayOpen.set(true);
  }

  protected toggleCollapsed(): void {
    this.collapsed.update((collapsed) => !collapsed);
    rememberCollapsed(this.collapsed());
  }

  protected add(): void {
    if (this.adds() === 'word') void this.editor.open(this.words);
    else void this.editor.open(this.phrases);
  }

  protected async retry(): Promise<void> {
    if ((await this.auth.load()) === 'signed-out') {
      await this.router.navigateByUrl(signInUrl(this.router, this.router.url));
    }
  }

  protected async signOut(): Promise<void> {
    this.overlayOpen.set(false);
    try {
      await this.auth.signOut();
    } catch {
      this.snackBar.open('Could not sign out. Try again', 'Close', { duration: 5000 });
      return;
    }
    await this.router.navigateByUrl('/signin');
  }
}
