import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { HOME } from '../pages';
import { Auth } from './auth';
import { signInUrl } from './sign-in-redirect';

/** Lets the page open when the server is unreachable, so that it can offer Retry. */
export const requireSignedIn: CanActivateFn = async (_route, state) => {
  const auth = inject(Auth);
  const router = inject(Router);
  if (auth.me()) return true;
  return (await auth.load()) === 'signed-out' ? signInUrl(router, state.url) : true;
};

export const requireSignedOut: CanActivateFn = async () => {
  const auth = inject(Auth);
  const router = inject(Router);
  if (auth.me() === null) return true;
  if (auth.me()) return router.parseUrl(HOME);
  return (await auth.load()) === 'signed-in' ? router.parseUrl(HOME) : true;
};
