const KEY = 'whetstone.menu';

// A browser can refuse storage; the menu then works but is not remembered.

export function wasCollapsed(): boolean {
  try {
    return localStorage.getItem(KEY) === 'collapsed';
  } catch {
    return false;
  }
}

export function rememberCollapsed(collapsed: boolean): void {
  try {
    localStorage.setItem(KEY, collapsed ? 'collapsed' : 'open');
  } catch {
    // Nothing to do.
  }
}
