import { Directive, output } from '@angular/core';

/** Touches that start this close to a side belong to the browser's back gesture. */
const EDGE = 24;
const FAR_ENOUGH = 60;
const SLOWEST_MS = 800;

/** Emits 1 for a swipe to the left (next) and -1 for a swipe to the right (previous). */
@Directive({
  selector: '[appSwipe]',
  host: {
    '(touchstart)': 'start($event)',
    '(touchend)': 'end($event)',
    '(touchcancel)': 'from = undefined',
  },
})
export class Swipe {
  readonly appSwipe = output<1 | -1>();

  protected from: { x: number; y: number; at: number } | undefined;

  protected start(event: TouchEvent): void {
    this.from = undefined;
    const touch = event.touches[0];
    // Two fingers zoom, and a zoomed page needs one finger to move around.
    if (!touch || event.touches.length > 1 || (window.visualViewport?.scale ?? 1) > 1.01) return;
    if (touch.clientX < EDGE || touch.clientX > window.innerWidth - EDGE) return;
    this.from = { x: touch.clientX, y: touch.clientY, at: event.timeStamp };
  }

  protected end(event: TouchEvent): void {
    const from = this.from;
    const touch = event.changedTouches[0];
    this.from = undefined;
    if (!from || !touch || event.timeStamp - from.at > SLOWEST_MS) return;
    const across = touch.clientX - from.x;
    const down = touch.clientY - from.y;
    if (Math.abs(across) < FAR_ENOUGH || Math.abs(across) < 2 * Math.abs(down)) return;
    this.appSwipe.emit(across < 0 ? 1 : -1);
  }
}
