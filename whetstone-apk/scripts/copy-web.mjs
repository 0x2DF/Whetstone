// Angular only reads the page and pictures from inside this folder, so take fresh copies of
// the web app's before each build. The copies are not committed.
import { cpSync, mkdirSync, rmSync } from 'node:fs';

const target = new URL('../web-copy/', import.meta.url);
rmSync(target, { recursive: true, force: true });
mkdirSync(target);
cpSync(new URL('../../apps/web/public/', import.meta.url), new URL('public/', target), {
  recursive: true,
});
cpSync(new URL('../../apps/web/src/index.html', import.meta.url), new URL('index.html', target));
