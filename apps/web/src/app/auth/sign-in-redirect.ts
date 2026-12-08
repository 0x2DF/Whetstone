import { Router, UrlTree } from '@angular/router';
import { HOME } from '../pages';

/** The sign-in screen, remembering the view to come back to. */
export function signInUrl(router: Router, returnTo: string): UrlTree {
  return router.createUrlTree(['/signin'], {
    queryParams: returnTo === HOME || returnTo === '/' ? {} : { returnTo },
  });
}
