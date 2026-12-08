import { HttpErrorResponse, HttpInterceptorFn } from '@angular/common/http';
import { inject } from '@angular/core';
import { Router } from '@angular/router';
import { tap } from 'rxjs';
import { Auth } from './auth';
import { signInUrl } from './sign-in-redirect';

/** A session that has expired sends the user to sign in, then back to the same view. */
export const sessionInterceptor: HttpInterceptorFn = (request, next) => {
  const auth = inject(Auth);
  const router = inject(Router);
  // Here a 401 is an ordinary answer, which the caller handles.
  if (request.url === '/api/me' || request.url.startsWith('/api/auth/')) return next(request);
  return next(request).pipe(
    tap({
      error: (error: unknown) => {
        // Only the first of several refused requests has someone to sign out.
        if (error instanceof HttpErrorResponse && error.status === 401 && auth.me()) {
          auth.forget();
          void router.navigateByUrl(signInUrl(router, router.url));
        }
      },
    }),
  );
};
