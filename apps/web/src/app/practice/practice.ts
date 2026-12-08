import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { BreakpointObserver } from '@angular/cdk/layout';
import { afterRenderEffect, Component, ElementRef, inject, viewChild } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { MatButtonModule } from '@angular/material/button';
import { MatSnackBar } from '@angular/material/snack-bar';
import type { CheckResult, NextClue } from '@whetstone/shared';
import { firstValueFrom, map } from 'rxjs';
import { Auth } from '../auth/auth';
import { Words } from '../entries/decks';
import { Icon } from '../shell/icon';
import { DESKTOP } from '../shell/shell';
import { PracticeState } from './practice-state';

/** A word's clues, the box to type it in, and the result. */
@Component({
  selector: 'app-practice',
  imports: [Icon, MatButtonModule],
  templateUrl: './practice.html',
  styleUrls: ['../entries/entry.scss', '../entries/states.scss', './practice.scss'],
  host: { '(document:keydown.enter)': 'enter($event)' },
})
export class Practice {
  private readonly http = inject(HttpClient);
  private readonly snackBar = inject(MatSnackBar);
  private readonly auth = inject(Auth);
  private readonly words = inject(Words);
  protected readonly state = inject(PracticeState);

  private readonly desktop = toSignal(
    inject(BreakpointObserver)
      .observe(DESKTOP)
      .pipe(map((screen) => screen.matches)),
    { requireSync: true },
  );

  private readonly box = viewChild<ElementRef<HTMLInputElement>>('box');
  private readonly nextButton = viewChild('nextButton', { read: ElementRef<HTMLButtonElement> });

  constructor() {
    const { status } = this.state.turn();
    // An empty list or a failure is asked about again: words may have been added since.
    if (status === 'idle' || status === 'empty' || status === 'failed') void this.draw();

    // So that Enter checks and then moves on. A phone is left alone until it is tapped,
    // because its keyboard would cover the clues.
    afterRenderEffect(() => {
      if (this.desktop()) this.box()?.nativeElement.focus();
    });
    afterRenderEffect(() => this.nextButton()?.nativeElement.focus());
  }

  protected async draw(): Promise<void> {
    this.state.draft.set('');
    this.state.turn.set({ status: 'loading' });
    try {
      const { clue } = await firstValueFrom(this.http.get<NextClue>('/api/practice/next'));
      this.state.turn.set(clue ? { status: 'asking', clue, checking: false } : { status: 'empty' });
    } catch {
      this.state.turn.set({ status: 'failed' });
    }
  }

  protected async check(): Promise<void> {
    const turn = this.state.turn();
    // One check for a word, so one answer cannot score twice.
    if (turn.status !== 'asking' || turn.checking) return;
    const { id } = turn.clue;
    const typed = this.state.draft();
    this.state.turn.set({ ...turn, checking: true });
    try {
      const result = await firstValueFrom(
        this.http.post<CheckResult>('/api/practice/check', { id, answer: typed }),
      );
      this.state.turn.set({ status: 'answered', typed, result });
      this.auth.setTotalScore(result.totalScore);
      this.words.setScore(id, result.wordScore);
    } catch (error) {
      this.state.turn.set(turn);
      const status = error instanceof HttpErrorResponse ? error.status : 0;
      // The session interceptor is already leaving for the sign-in screen.
      if (status === 401) return;
      const gone = status === 404;
      this.snackBar.open(
        gone ? 'That entry was removed' : 'Could not check the answer. Try again',
        'Close',
        { duration: 5000 },
      );
      if (gone) {
        void this.words.load();
        void this.draw();
      }
    }
  }

  protected next(): void {
    if (this.state.turn().status !== 'answered') return;
    document.documentElement.scrollTop = 0;
    void this.draw();
  }

  /** A held key must not check the next word, or skip past a result. */
  protected ignoreRepeat(event: Event): void {
    if ((event as KeyboardEvent).repeat) event.preventDefault();
  }

  /** Enter moves on from a result even when nothing has the focus. */
  protected enter(event: Event): void {
    if (event.target === document.body && !(event as KeyboardEvent).repeat) this.next();
  }
}
