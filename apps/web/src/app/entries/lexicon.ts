import { Component, computed, inject } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { mask } from '@whetstone/shared';
import { Browser } from './browser';
import { Words } from './decks';
import { Editor } from './editor';
import { revealed } from './revealed';
import type { Searchable } from './search';

@Component({
  selector: 'app-lexicon',
  imports: [Browser, MatButtonModule],
  template: `
    <app-browser
      [deck]="words"
      (add)="editor.open(words)"
      (edit)="editor.open(words, words.current())"
      [searchable]="searchable()"
      noun="words"
      head="word"
      meaning="definition"
    >
      @if (view(); as word) {
        @if (!words.filters().hideHead || shown().head) {
          <h2>{{ word.word }}</h2>
        }
        @if (words.filters().hideHead) {
          <button mat-stroked-button type="button" class="reveal" (click)="toggle('head')">
            {{ shown().head ? 'Hide word' : 'Reveal word' }}
          </button>
        }
        <p class="muted score">
          Score {{ word.score }}
          <span class="meter" aria-hidden="true"><span [style.width.%]="word.score"></span></span>
        </p>

        @if (!words.filters().hideMeaning || shown().meaning) {
          <p class="meaning">{{ word.definition }}</p>
        }
        @if (words.filters().hideMeaning) {
          <button mat-stroked-button type="button" class="reveal" (click)="toggle('meaning')">
            {{ shown().meaning ? 'Hide definition' : 'Reveal definition' }}
          </button>
        }

        <h3>Examples</h3>
        <ul>
          @for (example of word.examples; track $index) {
            <li>{{ example }}</li>
          }
        </ul>

        @if (word.synonyms.length) {
          <h3>Synonyms</h3>
          <p>{{ word.synonyms.join(' · ') }}</p>
        }
      }
    </app-browser>
  `,
  styleUrl: './entry.scss',
})
export class Lexicon {
  protected readonly words = inject(Words);
  protected readonly shown = revealed(this.words);
  protected readonly editor = inject(Editor);

  /** The word on screen, masked wherever it appears while it is hidden. */
  protected readonly view = computed(() => {
    const word = this.words.current();
    if (!word || !this.words.filters().hideHead || this.shown().head) return word;
    const hide = (text: string) => mask(text, word.word);
    return {
      ...word,
      definition: hide(word.definition),
      examples: word.examples.map(hide),
      synonyms: word.synonyms.map(hide),
    };
  });

  protected readonly searchable = computed<Searchable[]>(() =>
    this.words.entries().map(({ id, word, definition, synonyms }) => ({
      id,
      fields: [[word], [definition], synonyms],
      meaning: 1,
    })),
  );

  protected toggle(field: 'head' | 'meaning'): void {
    this.shown.update((shown) => ({ ...shown, [field]: !shown[field] }));
  }
}
