import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { inject, Injectable, signal } from '@angular/core';
import type { Login, Me } from '@whetstone/shared';
import { firstValueFrom } from 'rxjs';

export type SessionState = 'signed-in' | 'signed-out' | 'unreachable';

@Injectable({ providedIn: 'root' })
export class Auth {
  private readonly http = inject(HttpClient);
  private readonly user = signal<Me | null | undefined>(undefined);
  private readonly failed = signal(false);

  /** The signed-in user, null when nobody is, undefined until the server has said. */
  readonly me = this.user.asReadonly();
  /** The server could not say who is signed in. */
  readonly unreachable = this.failed.asReadonly();

  async load(): Promise<SessionState> {
    try {
      this.set(await firstValueFrom(this.http.get<Me>('/api/me')));
      return 'signed-in';
    } catch (error) {
      if (error instanceof HttpErrorResponse && error.status === 401) {
        this.forget();
        return 'signed-out';
      }
      this.set(undefined);
      this.failed.set(true);
      return 'unreachable';
    }
  }

  async signIn(login: Login): Promise<void> {
    this.set(await firstValueFrom(this.http.post<Me>('/api/auth/login', login)));
  }

  async signOut(): Promise<void> {
    await firstValueFrom(this.http.post('/api/auth/logout', null));
    this.forget();
  }

  /** Practice has changed the overall score. */
  setTotalScore(totalScore: number): void {
    this.user.update((me) => me && { ...me, totalScore });
  }

  /** Nobody is signed in any more. */
  forget(): void {
    this.set(null);
  }

  private set(me: Me | null | undefined): void {
    this.user.set(me);
    this.failed.set(false);
  }
}
