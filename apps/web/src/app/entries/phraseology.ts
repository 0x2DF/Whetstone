import { Component, computed, inject } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { mask } from '@whetstone/shared';
import { Browser } from './browser';
import { Phrases } from './decks';
import { Editor } from './editor';
import { revealed } from './revealed';
import type { Searchable } from './search';

@Component({
  selector: 'app-phraseology',
  imports: [Browser, MatButtonModule],
  template: `
    <app-browser
      [deck]="phrases"
      (add)="editor.open(phrases)"
      (edit)="editor.open(phrases, phrases.current())"
      [searchable]="searchable()"
      noun="phrases"
      head="phrase"
      meaning="interpretation"
    >
      @if (view(); as entry) {
        <div class="byline">
          <span class="muted">{{ entry.author || 'Unknown' }}</span>
          @if (entry.type === 'quote') {
            <span class="chip">Quote</span>
          }
        </div>
        @if (entry.unverifiedAuthor) {
          <div class="unverified">
            <span><span aria-hidden="true">⚠</span> Author unverified</span>
            <button
              mat-stroked-button
              type="button"
              class="reveal"
              [disabled]="phrases.confirming() === entry.id"
              (click)="phrases.confirmAuthor(entry.id)"
            >
              Confirm
            </button>
            <button
              mat-stroked-button
              type="button"
              class="reveal"
              (click)="editor.open(phrases, phrases.current())"
            >
              Edit
            </button>
          </div>
        }

        @if (!phrases.filters().hideHead || shown().head) {
          <h2>{{ entry.phrase }}</h2>
        }
        @if (phrases.filters().hideHead) {
          <button mat-stroked-button type="button" class="reveal" (click)="toggle('head')">
            {{ shown().head ? 'Hide phrase' : 'Reveal phrase' }}
          </button>
        }

        @if (!phrases.filters().hideMeaning || shown().meaning) {
          <p class="meaning">{{ entry.interpretation }}</p>
        }
        @if (phrases.filters().hideMeaning) {
          <button mat-stroked-button type="button" class="reveal" (click)="toggle('meaning')">
            {{ shown().meaning ? 'Hide interpretation' : 'Reveal interpretation' }}
          </button>
        }
      }
    </app-browser>
  `,
  styleUrl: './entry.scss',
  styles: `
    .byline {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 0.5rem;
      min-height: 2rem;
      margin-bottom: 0.5rem;
      // Room for the star and the pencil.
      padding-right: 5.5rem;
    }

    .chip {
      padding: 0 0.5rem;
      border-radius: 999px;
      background: var(--mat-sys-primary-container);
      color: var(--mat-sys-on-primary-container);
      font: var(--mat-sys-label-medium);
      line-height: 1.5rem;
    }

    .unverified {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 0 0.75rem;
      margin-bottom: 1rem;
      color: var(--mat-sys-primary);
    }

    // The notice takes a line of its own, so that the two buttons stay together.
    .unverified > span {
      flex-basis: 100%;
    }

    // A phrase can run to several lines, so it is set smaller than a word.
    h2 {
      padding-right: 0;
      font: 400 clamp(1.625rem, 6vw, 2.125rem) / 1.35 var(--app-font-entry);
    }
  `,
})
export class Phraseology {
  protected readonly phrases = inject(Phrases);
  protected readonly shown = revealed(this.phrases);
  protected readonly editor = inject(Editor);

  /** The entry on screen, with the phrase masked wherever it appears while hidden. */
  protected readonly view = computed(() => {
    const entry = this.phrases.current();
    if (!entry || !this.phrases.filters().hideHead || this.shown().head) return entry;
    return {
      ...entry,
      author: mask(entry.author, entry.phrase),
      interpretation: mask(entry.interpretation, entry.phrase),
    };
  });

  protected readonly searchable = computed<Searchable[]>(() =>
    this.phrases.entries().map(({ id, phrase, author, interpretation }) => ({
      id,
      fields: [[phrase], [author], [interpretation]],
      meaning: 2,
    })),
  );

  protected toggle(field: 'head' | 'meaning'): void {
    this.shown.update((shown) => ({ ...shown, [field]: !shown[field] }));
  }
}
