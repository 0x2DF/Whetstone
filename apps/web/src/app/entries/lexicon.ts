import { Component, computed, inject } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatSnackBar } from '@angular/material/snack-bar';
import { mask } from '@whetstone/shared';
import { Icon } from '../shell/icon';
import { Browser } from './browser';
import { Words } from './decks';
import { Editor } from './editor';
import { revealed } from './revealed';
import type { Searchable } from './search';
import { Speaker } from './speaker';

@Component({
  selector: 'app-lexicon',
  imports: [Browser, Icon, MatButtonModule],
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
          <div class="headword">
            <h2>{{ word.word }}</h2>
            @if (speaker.available) {
              <button mat-icon-button type="button" aria-label="Pronounce" (click)="pronounce()">
                <app-icon name="speaker" />
              </button>
            }
          </div>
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
  protected readonly speaker = inject(Speaker);
  private readonly snackBar = inject(MatSnackBar);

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

  protected pronounce(): void {
    const word = this.words.current();
    if (!word) return;
    this.speaker.speak(word.word).catch(() => {
      this.snackBar.open('Could not play the word', 'Close', { duration: 4000 });
    });
  }

  protected toggle(field: 'head' | 'meaning'): void {
    this.shown.update((shown) => ({ ...shown, [field]: !shown[field] }));
  }
}
