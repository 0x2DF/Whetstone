import { Injectable, signal } from '@angular/core';
import type { CheckResult, Clue } from '@whetstone/shared';

export type Turn =
  | { status: 'idle' | 'loading' | 'failed' | 'empty' }
  | { status: 'asking'; clue: Clue; checking: boolean }
  | { status: 'answered'; typed: string; result: CheckResult };

/**
 * Where Practice has got to. The signed-in frame holds it, so looking at another view and
 * coming back does not draw a new word, which would be a way to skip one.
 */
@Injectable()
export class PracticeState {
  readonly turn = signal<Turn>({ status: 'idle' });
  /** What has been typed and not yet checked. */
  readonly draft = signal('');
}
