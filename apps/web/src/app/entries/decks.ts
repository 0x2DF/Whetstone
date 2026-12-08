import { Injectable, signal } from '@angular/core';
import type { Phrase, Word } from '@whetstone/shared';
import { firstValueFrom } from 'rxjs';
import { Deck } from './deck';

// Provided by the signed-in frame, not the root, so signing out drops them.

@Injectable()
export class Words extends Deck<Word> {
  constructor() {
    super('/api/words', 'words');
  }

  /** Practice has changed a score. */
  setScore(id: number, score: number): void {
    this.patch(id, { score });
  }
}

@Injectable()
export class Phrases extends Deck<Phrase> {
  private readonly confirmingId = signal<number | null>(null);
  readonly confirming = this.confirmingId.asReadonly();

  constructor() {
    super('/api/phrases', 'phrases');
  }

  async confirmAuthor(id: number): Promise<void> {
    if (this.confirmingId() !== null) return;
    this.confirmingId.set(id);
    try {
      const url = `${this.url}/${id}/confirm-author`;
      const { author, unverifiedAuthor } = await firstValueFrom(this.http.post<Phrase>(url, null));
      // Not the whole answer: a star may have changed while this was on its way.
      this.patch(id, { author, unverifiedAuthor });
    } catch (error) {
      this.report(error, 'Could not confirm the author');
    } finally {
      this.confirmingId.set(null);
    }
  }
}
