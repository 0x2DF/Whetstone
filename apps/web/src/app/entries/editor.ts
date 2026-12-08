import { inject, Injectable, Injector } from '@angular/core';
import type { Phrase, Word } from '@whetstone/shared';
import { Auth } from '../auth/auth';
import type { Phrases, Words } from './decks';
import type { EntryDialog } from './entry-dialog';

export type EditorData =
  { deck: Words; entry: Word | undefined } | { deck: Phrases; entry: Phrase | undefined };

/**
 * Opens the add and edit dialog. The frame needs this from the start, so the dialog and
 * what it is built from are only loaded on first use.
 */
@Injectable({ providedIn: 'root' })
export class Editor {
  private readonly injector = inject(Injector);
  private readonly auth = inject(Auth);

  private form: EntryDialog | undefined;
  private opening = false;

  /** With an entry it is edited; without one, a new entry is added. */
  async open(...[deck, entry]: [Words, Word?] | [Phrases, Phrase?]): Promise<void> {
    if (this.opening || this.form) return;
    this.opening = true;
    try {
      const { openEntryDialog } = await import('./entry-dialog');
      const ref = openEntryDialog(this.injector, { deck, entry } as EditorData);
      this.form = ref.componentInstance;
      ref.afterClosed().subscribe(() => (this.form = undefined));
    } finally {
      this.opening = false;
    }
  }

  /** Whether the view may be left, as the phone's back button does. */
  leave(): boolean | Promise<boolean> {
    if (!this.form) return true;
    // A session that has ended leaves nothing that could be saved.
    if (!this.auth.me()) {
      this.form.discard();
      return true;
    }
    return this.form.cancel();
  }
}
