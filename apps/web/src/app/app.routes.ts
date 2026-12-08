import { Routes } from '@angular/router';
import { requireSignedIn, requireSignedOut } from './auth/auth.guards';
import { HOME, PAGES } from './pages';
import { EmptyPage } from './pages/empty-page';
import { Shell } from './shell/shell';

export const routes: Routes = [
  {
    path: 'signin',
    // Loaded only when needed: a session lasts 30 days, so most visits skip this screen.
    loadComponent: () => import('./signin/signin').then((m) => m.SignIn),
    title: 'Sign in · Whetstone',
    canActivate: [requireSignedOut],
  },
  {
    path: '',
    component: Shell,
    canActivate: [requireSignedIn],
    children: [
      { path: '', pathMatch: 'full', redirectTo: HOME },
      ...PAGES.map(({ path, label }) => ({
        path,
        component: EmptyPage,
        title: `${label} · Whetstone`,
      })),
    ],
  },
  { path: '**', redirectTo: '' },
];
