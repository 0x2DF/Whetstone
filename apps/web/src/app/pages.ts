import type { IconName } from './shell/icon';

/** The views listed in the menu. The first one opens after sign-in. */
export const PAGES = [
  { path: 'lexicon', label: 'Lexicon', icon: 'book' },
  { path: 'phraseology', label: 'Phraseology', icon: 'quote' },
  { path: 'practice', label: 'Practice', icon: 'pencil' },
] as const satisfies readonly { path: string; label: string; icon: IconName }[];

export const HOME = `/${PAGES[0].path}`;
