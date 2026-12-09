import { NgTemplateOutlet } from '@angular/common';
import { Component, computed, ElementRef, input, output, signal, viewChild } from '@angular/core';
import {
  MatAutocompleteModule,
  MatAutocompleteSelectedEvent,
} from '@angular/material/autocomplete';
import { Icon } from '../shell/icon';
import { search, Searchable } from './search';

/** More than anyone scrolls through; typing another letter narrows the list. */
const MOST = 50;

@Component({
  selector: 'app-search-box',
  imports: [Icon, MatAutocompleteModule, NgTemplateOutlet],
  template: `
    <app-icon name="search" />
    <input
      #box
      type="search"
      placeholder="Search..."
      aria-label="Search"
      autocomplete="off"
      autocapitalize="off"
      autocorrect="off"
      spellcheck="false"
      [matAutocomplete]="list"
      (input)="typed.set(box.value)"
    />
    <mat-autocomplete
      #list="matAutocomplete"
      class="suggestions"
      autoActiveFirstOption
      (optionSelected)="choose($event)"
    >
      @for (suggestion of suggestions(); track suggestion.id) {
        <mat-option [value]="suggestion.id">
          <span class="line title">
            <ng-container *ngTemplateOutlet="marked; context: { $implicit: suggestion.title }" />
          </span>
          <span class="line">
            <ng-container *ngTemplateOutlet="marked; context: { $implicit: suggestion.preview }" />
          </span>
        </mat-option>
      } @empty {
        @if (typed().trim()) {
          <mat-option disabled>No matches</mat-option>
        }
      }
      @if (more()) {
        <mat-option disabled>Keep typing to see more</mat-option>
      }
    </mat-autocomplete>

    <ng-template #marked let-line>
      {{ line.before }}<mark>{{ line.match }}</mark
      >{{ line.after }}
    </ng-template>
  `,
  styles: `
    :host {
      display: block;
      position: relative;
    }

    app-icon {
      position: absolute;
      top: 12px;
      left: 0.875rem;
      color: var(--mat-sys-on-surface-variant);
      pointer-events: none;
    }

    input {
      box-sizing: border-box;
      width: 100%;
      min-height: 48px;
      padding: 0 1rem 0 2.875rem;
      border: 1px solid var(--mat-sys-outline-variant);
      border-radius: 999px;
      background: var(--app-card);
      box-shadow: var(--app-shadow);
      color: var(--mat-sys-on-surface);
      font: inherit;
    }

    // Material draws the list outside this component, and lets a long line widen it.
    ::ng-deep .suggestions.mat-mdc-autocomplete-panel {
      max-height: 50dvh;
    }

    ::ng-deep .suggestions .mdc-list-item__primary-text {
      width: 100%;
      min-width: 0;
    }

    .line {
      display: block;
      overflow: hidden;
      color: var(--mat-sys-on-surface-variant);
      font: var(--mat-sys-body-medium);
      line-height: 1.5;
      white-space: nowrap;
      text-overflow: ellipsis;
    }

    .title {
      font: var(--mat-sys-body-large);
      font-family: var(--app-font-entry);
    }

    mark {
      background: none;
      color: var(--mat-sys-primary);
      font-weight: 700;
    }
  `,
})
export class SearchBox {
  readonly entries = input.required<Searchable[]>();
  readonly chosen = output<number>();

  protected readonly typed = signal('');
  private readonly found = computed(() => search(this.entries(), this.typed()));
  protected readonly suggestions = computed(() => this.found().slice(0, MOST));
  protected readonly more = computed(() => this.found().length > MOST);

  private readonly box = viewChild.required<ElementRef<HTMLInputElement>>('box');

  focus(): void {
    this.box().nativeElement.focus();
  }

  protected choose(event: MatAutocompleteSelectedEvent): void {
    this.chosen.emit(event.option.value);
    // Empty the box and let go of it, so the keyboard closes and the arrow keys work.
    const box = this.box().nativeElement;
    box.value = '';
    this.typed.set('');
    // After Material, which puts the focus back on the box when an option is chosen.
    setTimeout(() => box.blur());
  }
}
