import {
  afterRenderEffect,
  Component,
  effect,
  ElementRef,
  inject,
  input,
  output,
  untracked,
  viewChild,
} from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatDialog } from '@angular/material/dialog';
import { Icon } from '../shell/icon';
import type { Deck } from './deck';
import type { Searchable } from './search';
import { SearchBox } from './search-box';
import { Swipe } from './swipe';

/**
 * What the Lexicon and Phraseology views share: search, filters, moving and starring.
 * The view supplies the entry itself as content, and opens the form to add or edit.
 */
@Component({
  selector: 'app-browser',
  imports: [Icon, MatButtonModule, SearchBox, Swipe],
  templateUrl: './browser.html',
  styleUrls: ['./states.scss', './browser.scss'],
  host: { '(document:keydown)': 'key($event)' },
})
export class Browser {
  readonly deck = input.required<Deck<{ id: number; starred: boolean }>>();
  readonly searchable = input.required<Searchable[]>();
  /** "words" or "phrases", as in "No words yet". */
  readonly noun = input.required<string>();
  /** The names of the two fields that can be hidden. */
  readonly head = input.required<string>();
  readonly meaning = input.required<string>();
  readonly add = output();
  readonly edit = output();

  private readonly dialog = inject(MatDialog);
  private readonly searchBox = viewChild(SearchBox);
  private readonly card = viewChild<ElementRef<HTMLElement>>('card');
  /** Which way the last move went, so that the next entry slides in from that side. */
  private step = 0;

  constructor() {
    // A new entry is read from the top.
    let before: number | undefined;
    effect(() => {
      const id = this.deck().current()?.id;
      untracked(() => {
        if (before !== undefined && id !== before) document.documentElement.scrollTop = 0;
        before = id;
      });
    });

    let shown: number | undefined;
    afterRenderEffect(() => {
      const id = this.deck().current()?.id;
      const card = this.card()?.nativeElement;
      if (id !== undefined && shown !== undefined && id !== shown) this.slideIn(card);
      shown = id;
    });
  }

  protected move(step: 1 | -1): void {
    this.step = step;
    this.deck().move(step);
  }

  private slideIn(card: HTMLElement | undefined): void {
    const from = this.step;
    this.step = 0;
    // Not every browser can animate, and some people ask for no motion.
    if (!card?.animate || window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return;
    card.animate(
      [
        { opacity: 0, transform: `translateX(${from * 2}rem)` },
        { opacity: 1, transform: 'none' },
      ],
      { duration: 220, easing: 'ease-out' },
    );
  }

  protected key(event: KeyboardEvent): void {
    if (event.defaultPrevented || event.ctrlKey || event.metaKey || event.altKey) return;
    // Nothing behind a dialog moves.
    if (this.dialog.openDialogs.length) return;
    const target = event.target as HTMLElement;
    // Not while typing, nor while the phone menu or a pop-up has the focus.
    if (target.closest('input, textarea, select, [contenteditable], .mat-drawer-over')) return;
    if (target.closest('.cdk-overlay-container')) return;

    if (event.key === 'ArrowRight') this.move(1);
    else if (event.key === 'ArrowLeft') this.move(-1);
    else if (event.key === '/') this.searchBox()?.focus();
    else if (event.key.toLowerCase() === 's' && !event.repeat) void this.deck().toggleStar();
    else return;
    event.preventDefault();
  }
}
