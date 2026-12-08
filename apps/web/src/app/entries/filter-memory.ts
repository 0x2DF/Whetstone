/** `hideHead` is the word or phrase; `hideMeaning` the definition or interpretation. */
export interface Filters {
  priorityOnly: boolean;
  hideHead: boolean;
  hideMeaning: boolean;
}

const key = (name: string) => `whetstone.filters.${name}`;

// A browser can refuse storage; the filters then work but are not remembered.

export function rememberedFilters(name: string): Filters {
  let saved: Partial<Record<keyof Filters, unknown>> = {};
  try {
    saved = JSON.parse(localStorage.getItem(key(name)) ?? '{}') ?? {};
  } catch {
    // Nothing usable was saved.
  }
  return {
    priorityOnly: saved.priorityOnly === true,
    hideHead: saved.hideHead === true,
    hideMeaning: saved.hideMeaning === true,
  };
}

export function rememberFilters(name: string, filters: Filters): void {
  try {
    localStorage.setItem(key(name), JSON.stringify(filters));
  } catch {
    // Nothing to do.
  }
}
