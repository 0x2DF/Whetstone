import { computed, linkedSignal, Signal, WritableSignal } from '@angular/core';
import type { Deck } from './deck';

/**
 * Which hidden fields have been revealed. Both start hidden again on leaving the
 * entry, and when a hide filter changes.
 */
export function revealed(
  deck: Deck<{ id: number; starred: boolean }>,
): WritableSignal<{ head: boolean; meaning: boolean }> {
  const place = computed(() => {
    const { hideHead, hideMeaning } = deck.filters();
    return `${deck.current()?.id} ${hideHead} ${hideMeaning}`;
  });
  return linkedSignal({ source: place, computation: () => ({ head: false, meaning: false }) });
}
