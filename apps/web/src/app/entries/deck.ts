import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { computed, inject, signal } from '@angular/core';
import { MatSnackBar } from '@angular/material/snack-bar';
import { firstValueFrom } from 'rxjs';
import { Filters, rememberFilters, rememberedFilters } from './filter-memory';

export type DeckState = 'idle' | 'loading' | 'ready' | 'failed';

/**
 * One collection, held in a shuffled order, and the entry on screen.
 * It lives as long as the signed-in frame, so one user's stars never reach another.
 */
export abstract class Deck<T extends { id: number; starred: boolean }> {
  protected readonly http = inject(HttpClient);
  private readonly snackBar = inject(MatSnackBar);

  private readonly loadState = signal<DeckState>('idle');
  private readonly order = signal<T[]>([]);
  private readonly currentId = signal<number | null>(null);
  private readonly chosen;
  private readonly saving = new Set<number>();
  private loading = false;

  readonly state = this.loadState.asReadonly();
  readonly entries = this.order.asReadonly();
  readonly filters;

  /** The entry on screen. It need not pass the filter: search can pick any entry. */
  readonly current = computed(() => this.order().find((entry) => entry.id === this.currentId()));
  private readonly shown = computed(() => this.order().filter((entry) => this.passes(entry)));
  readonly count = computed(() => this.shown().length);
  /** Counting from 1, or 0 when the entry on screen does not pass the filter. */
  readonly position = computed(
    () => this.shown().findIndex((entry) => entry.id === this.currentId()) + 1,
  );

  protected constructor(
    readonly url: string,
    readonly kind: 'words' | 'phrases',
  ) {
    this.chosen = signal(rememberedFilters(kind));
    this.filters = this.chosen.asReadonly();
  }

  ensureLoaded(): void {
    if (this.loadState() === 'idle') void this.load();
  }

  /** Fetches the collection. A later load keeps the order and, if it can, the place. */
  async load(): Promise<void> {
    if (this.loading) return;
    this.loading = true;
    const first = this.loadState() !== 'ready';
    if (first) this.loadState.set('loading');
    try {
      const fetched = await firstValueFrom(this.http.get<T[]>(this.url));
      if (first) {
        this.order.set(shuffled(fetched));
        this.showFirst();
        this.loadState.set('ready');
      } else {
        this.merge(fetched);
      }
    } catch (error) {
      if (first) this.loadState.set('failed');
      else this.report(error, 'Could not reload the list');
    } finally {
      this.loading = false;
    }
  }

  /** The next or previous entry that passes the filter, wrapping at both ends. */
  move(step: 1 | -1): void {
    const order = this.order();
    const found = order.findIndex((entry) => entry.id === this.currentId());
    const from = found >= 0 || step === 1 ? found : 0;
    for (let distance = 1; distance <= order.length; distance++) {
      const index = (from + step * distance + order.length * 2) % order.length;
      const entry = order[index]!;
      if (this.passes(entry)) {
        this.currentId.set(entry.id);
        return;
      }
    }
    this.currentId.set(null);
  }

  shuffle(): void {
    const before = this.currentId();
    this.order.set(shuffled(this.order()));
    this.showFirst();
    // Shuffle should be seen to do something.
    if (this.currentId() === before && this.count() > 1) this.move(1);
  }

  show(id: number): void {
    this.currentId.set(id);
  }

  /** Adds an entry, or changes the one with this id. Throws when the server refuses. */
  async save(input: object, id?: number): Promise<void> {
    if (id === undefined) {
      const added = await firstValueFrom(this.http.post<T>(this.url, input));
      // Next to the entry on screen, and shown in its place.
      this.order.update((order) => {
        const at = order.findIndex((entry) => entry.id === this.currentId());
        const after = at < 0 ? order.length : at + 1;
        return [...order.slice(0, after), added, ...order.slice(after)];
      });
      this.currentId.set(added.id);
      return;
    }
    try {
      const saved = await firstValueFrom(this.http.put<T>(`${this.url}/${id}`, input));
      // Not the star: it may have changed while this was on its way.
      const { starred, ...changes } = saved;
      this.patch(id, changes as unknown as Partial<T>);
    } catch (error) {
      if (error instanceof HttpErrorResponse && error.status === 404) {
        this.report(error, 'Could not save the entry');
      }
      throw error;
    }
  }

  toggleFilter(filter: keyof Filters): void {
    this.chosen.update((filters) => ({ ...filters, [filter]: !filters[filter] }));
    rememberFilters(this.kind, this.chosen());
    if (filter !== 'priorityOnly') return;
    const current = this.current();
    if (!current) this.showFirst();
    else if (!this.passes(current)) this.move(1);
  }

  /** Changes the star at once, and changes it back if the server does not take it. */
  async toggleStar(): Promise<void> {
    const entry = this.current();
    // One request at a time for an entry, so that two cannot arrive out of order.
    if (!entry || this.saving.has(entry.id)) return;
    const { id, starred } = entry;
    this.saving.add(id);
    this.patch(id, { starred: !starred } as Partial<T>);
    try {
      await firstValueFrom(this.http.put(`${this.url}/${id}/star`, { starred: !starred }));
    } catch (error) {
      this.patch(id, { starred } as Partial<T>);
      this.report(error, 'Could not save the star');
    } finally {
      this.saving.delete(id);
    }
  }

  protected patch(id: number, changes: Partial<T>): void {
    this.order.update((order) =>
      order.map((entry) => (entry.id === id ? { ...entry, ...changes } : entry)),
    );
  }

  /** Says why an action failed. */
  protected report(error: unknown, message: string): void {
    const status = error instanceof HttpErrorResponse ? error.status : 0;
    // The session interceptor is already leaving for the sign-in screen.
    if (status === 401) return;
    if (status === 404) void this.load();
    this.snackBar.open(status === 404 ? 'That entry was removed' : message, 'Close', {
      duration: 5000,
    });
  }

  private passes(entry: T): boolean {
    return !this.chosen().priorityOnly || entry.starred;
  }

  private showFirst(): void {
    this.currentId.set(this.shown()[0]?.id ?? null);
  }

  private merge(fetched: T[]): void {
    const unseen = new Map(fetched.map((entry) => [entry.id, entry]));
    const before = this.order();
    const at = before.findIndex((entry) => entry.id === this.currentId());
    const order: T[] = [];
    // Where the entry on screen was, counted among the entries that are still there.
    let place = 0;
    before.forEach((entry, index) => {
      const fresh = unseen.get(entry.id);
      if (!fresh) return;
      unseen.delete(entry.id);
      order.push(fresh);
      if (index < at) place++;
    });
    for (const entry of unseen.values()) {
      const index = Math.floor(Math.random() * (order.length + 1));
      order.splice(index, 0, entry);
      if (index <= place) place++;
    }
    this.order.set(order);
    if (!this.current()) {
      // Carry on from where the removed entry was.
      this.currentId.set(order[place - 1]?.id ?? null);
      this.move(1);
    }
  }
}

function shuffled<T>(items: readonly T[]): T[] {
  const result = [...items];
  for (let i = result.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [result[i], result[j]] = [result[j]!, result[i]!];
  }
  return result;
}
