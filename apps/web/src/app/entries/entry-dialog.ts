import { CdkTextareaAutosize } from '@angular/cdk/text-field';
import { HttpErrorResponse } from '@angular/common/http';
import { Component, ElementRef, inject, Injector, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormControl, FormRecord, ReactiveFormsModule } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import {
  MAT_DIALOG_DATA,
  MatDialog,
  MatDialogModule,
  MatDialogRef,
} from '@angular/material/dialog';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatRadioModule } from '@angular/material/radio';
import {
  phraseEditSchema,
  phraseInputSchema,
  wordInputSchema,
  type Phrase,
  type Word,
} from '@whetstone/shared';
import { filter, firstValueFrom } from 'rxjs';
import { DiscardDialog } from './discard-dialog';
import type { EditorData } from './editor';

interface Field {
  name: string;
  label: string;
  /** Several lines. */
  area?: boolean;
  hint?: string;
}

const FIELDS: Record<'words' | 'phrases', Field[]> = {
  words: [
    { name: 'word', label: 'Word' },
    { name: 'definition', label: 'Definition', area: true },
    { name: 'examples', label: 'Examples', area: true, hint: 'One per line' },
    {
      name: 'synonyms',
      label: 'Synonyms',
      area: true,
      hint: 'Optional. Separate with commas or semicolons',
    },
  ],
  phrases: [
    { name: 'author', label: 'Author', hint: 'Optional' },
    { name: 'phrase', label: 'Phrase', area: true },
    { name: 'interpretation', label: 'Interpretation', area: true },
  ],
};

export function openEntryDialog(injector: Injector, data: EditorData) {
  return injector.get(MatDialog).open<EntryDialog, EditorData>(EntryDialog, {
    data,
    panelClass: 'entry-dialog',
    maxWidth: '100vw',
    maxHeight: '100dvh',
    // Adding starts in the first field. Editing does not, so no keyboard covers the entry.
    autoFocus: data.entry ? 'dialog' : 'first-tabbable',
    // The dialog decides for itself, because it may have to ask first.
    disableClose: true,
    closeOnNavigation: false,
  });
}

/** The form for adding or editing a word or a phrase. */
@Component({
  selector: 'app-entry-dialog',
  imports: [
    CdkTextareaAutosize,
    MatButtonModule,
    MatDialogModule,
    MatFormFieldModule,
    MatInputModule,
    MatRadioModule,
    ReactiveFormsModule,
  ],
  templateUrl: './entry-dialog.html',
  styleUrl: './entry-dialog.scss',
  host: { '(window:beforeunload)': 'warn($event)' },
})
export class EntryDialog {
  private readonly data = inject<EditorData>(MAT_DIALOG_DATA);
  private readonly ref = inject<MatDialogRef<EntryDialog>>(MatDialogRef);
  private readonly dialog = inject(MatDialog);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);

  private readonly kind = this.data.deck.kind;
  protected readonly isPhrase = this.kind === 'phrases';
  protected readonly title = `${this.data.entry ? 'Edit' : 'Add'} ${this.isPhrase ? 'phrase' : 'word'}`;
  protected readonly fields = FIELDS[this.kind];
  /** The field that must not repeat an entry already in the list. */
  protected readonly head = this.isPhrase ? 'phrase' : 'word';

  protected readonly form = new FormRecord(
    Object.fromEntries(
      Object.entries(initialValues(this.data)).map(([name, value]) => [
        name,
        new FormControl(value, { nonNullable: true }),
      ]),
    ),
  );
  private readonly asOpened = JSON.stringify(this.form.getRawValue());

  protected readonly busy = signal(false);
  protected readonly failed = signal(false);
  /** The entry that already has this word or phrase. */
  protected readonly duplicate = signal<number | null>(null);

  /** The question about discarding, while it is being asked. */
  private asking: Promise<boolean> | undefined;

  constructor() {
    this.ref.backdropClick().subscribe(() => void this.cancel());
    this.ref
      .keydownEvents()
      .pipe(filter((event) => event.key === 'Escape'))
      .subscribe((event) => {
        event.preventDefault();
        void this.cancel();
      });
    this.form.controls[this.head]!.valueChanges.pipe(takeUntilDestroyed()).subscribe(() =>
      this.duplicate.set(null),
    );
  }

  /** Closes, asking first if something would be lost. False means the dialog stays. */
  async cancel(): Promise<boolean> {
    if (this.busy() || !(await this.mayDiscard())) return false;
    this.ref.close();
    return true;
  }

  /** Closes without asking, along with the question if it is up. */
  discard(): void {
    this.dialog.closeAll();
  }

  protected async save(): Promise<void> {
    if (this.busy()) return;
    this.failed.set(false);
    this.duplicate.set(null);

    // The server checks with the same schema, so this only saves a round trip.
    const values = this.form.getRawValue();
    const schema = !this.isPhrase
      ? wordInputSchema
      : this.data.entry
        ? phraseEditSchema
        : phraseInputSchema;
    const checked = schema.safeParse(values);
    if (!checked.success) {
      this.showErrors(checked.error.issues.map((issue) => [String(issue.path[0]), issue.message]));
      return;
    }

    this.busy.set(true);
    try {
      await this.data.deck.save(values, this.data.entry?.id);
      this.ref.close();
    } catch (error) {
      this.handle(error);
    } finally {
      this.busy.set(false);
    }
  }

  protected async showExisting(id: number): Promise<void> {
    if (!(await this.mayDiscard())) return;
    this.ref.close();
    const deck = this.data.deck;
    const listed = () => deck.entries().some((entry) => entry.id === id);
    // Someone else may have added it since the list was loaded.
    if (!listed()) await deck.load();
    if (listed()) deck.show(id);
  }

  /** Closing the tab or reloading would lose what was typed. */
  protected warn(event: BeforeUnloadEvent): void {
    if (this.changed()) event.preventDefault();
  }

  private changed(): boolean {
    return JSON.stringify(this.form.getRawValue()) !== this.asOpened;
  }

  private mayDiscard(): Promise<boolean> {
    if (!this.changed()) return Promise.resolve(true);
    this.asking ??= firstValueFrom(
      this.dialog.open<DiscardDialog, never, boolean>(DiscardDialog).afterClosed(),
    ).then((discard) => {
      this.asking = undefined;
      return discard === true;
    });
    return this.asking;
  }

  private handle(error: unknown): void {
    const response = error instanceof HttpErrorResponse ? error : undefined;
    switch (response?.status) {
      case 400:
        this.showErrors(Object.entries<string>(response.error?.fields ?? {}));
        return;
      case 409:
        if (typeof response.error?.id === 'number') this.duplicate.set(response.error.id);
        else this.failed.set(true);
        this.focus(this.head);
        return;
      // The session interceptor is already leaving, and the deck has said the entry is gone.
      case 401:
      case 404:
        this.ref.close();
        return;
      default:
        this.failed.set(true);
    }
  }

  /** Puts each message under its field and moves to the first of them. */
  private showErrors(errors: [field: string, message: string][]): void {
    const seen = new Set<string>();
    for (const [field, message] of errors) {
      const control = this.form.controls[field];
      if (!control || seen.has(field)) continue;
      seen.add(field);
      // Typing in the field clears it again.
      control.setErrors({ message });
      control.markAsTouched();
    }
    const first = this.fields.find((field) => seen.has(field.name));
    if (first) this.focus(first.name);
    else this.failed.set(true);
  }

  private focus(name: string): void {
    this.host.nativeElement.querySelector<HTMLElement>(`[name="${name}"]`)?.focus();
  }
}

/** The form's text, one value for each field, in the layout the API accepts. */
function initialValues({ deck, entry }: EditorData): Record<string, string> {
  if (deck.kind === 'words') {
    const word = entry as Word | undefined;
    return {
      word: word?.word ?? '',
      definition: word?.definition ?? '',
      examples: word?.examples.join('\n') ?? '',
      synonyms: word?.synonyms.join('; ') ?? '',
    };
  }
  const phrase = entry as Phrase | undefined;
  return {
    type: phrase?.type ?? 'phrase',
    author: phrase?.author ?? '',
    phrase: phrase?.phrase ?? '',
    interpretation: phrase?.interpretation ?? '',
  };
}
