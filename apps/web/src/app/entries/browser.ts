import { Component, effect, inject, input, output, untracked } from '@angular/core';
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
  }

  protected key(event: KeyboardEvent): void {
    if (event.defaultPrevented || event.ctrlKey || event.metaKey || event.altKey) return;
    // Nothing behind a dialog moves.
    if (this.dialog.openDialogs.length) return;
    const target = event.target as HTMLElement;
    // Not while typing, nor while the phone menu or a pop-up has the focus.
    if (target.closest('input, textarea, select, [contenteditable], .mat-drawer-over')) return;
    if (target.closest('.cdk-overlay-container')) return;

    if (event.key === 'ArrowRight') this.deck().move(1);
    else if (event.key === 'ArrowLeft') this.deck().move(-1);
    else if (event.key.toLowerCase() === 's' && !event.repeat) void this.deck().toggleStar();
    else return;
    event.preventDefault();
  }
}
