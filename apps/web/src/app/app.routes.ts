import { Routes } from '@angular/router';
import { requireSignedIn, requireSignedOut } from './auth/auth.guards';
import { leaveEditor } from './entries/leave-editor';
import { HOME, PAGES } from './pages';
import { Shell } from './shell/shell';

const VIEWS = {
  lexicon: () => import('./entries/lexicon').then((m) => m.Lexicon),
  phraseology: () => import('./entries/phraseology').then((m) => m.Phraseology),
  practice: () => import('./pages/empty-page').then((m) => m.EmptyPage),
};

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
        loadComponent: VIEWS[path],
        title: `${label} · Whetstone`,
        canDeactivate: [leaveEditor],
      })),
    ],
  },
  { path: '**', redirectTo: '' },
];
