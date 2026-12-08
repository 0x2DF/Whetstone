import { Component, computed, input } from '@angular/core';

// Line drawings on a 24 by 24 grid. Drawn here so that no icon font is downloaded.
const PATHS = {
  menu: 'M4 6h16M4 12h16M4 18h16',
  book: 'M12 6c-2-1.5-5-2-8-1v13c3-1 6-.5 8 1 2-1.5 5-2 8-1V5c-3-1-6-.5-8 1zm0 0v13',
  quote: 'M5 6h14v10H11l-4 4v-4H5zM9 10h6M9 13h4',
  pencil: 'M4 20l1-4L16 5l3 3L8 19zM14 7l3 3',
  plus: 'M12 5v14M5 12h14',
  correct: 'M4 12.5l5 5L20 6.5',
  wrong: 'M6 6l12 12M18 6L6 18',
  signOut: 'M10 5H5v14h5M10 12h10m-4-4 4 4-4 4',
  collapse: 'M12 6l-6 6 6 6M19 6l-6 6 6 6',
  expand: 'M5 6l6 6-6 6M12 6l6 6-6 6',
  star: 'M12 3.5l2.6 5.4 5.9.8-4.3 4.1 1.1 5.8L12 16.8l-5.3 2.8 1.1-5.8-4.3-4.1 5.9-.8z',
  previous: 'M15 5l-7 7 7 7',
  next: 'M9 5l7 7-7 7',
} as const;

export type IconName = keyof typeof PATHS;

@Component({
  selector: 'app-icon',
  host: { 'aria-hidden': 'true', '[class.filled]': 'filled()' },
  template: '<svg viewBox="0 0 24 24"><path [attr.d]="path()" /></svg>',
  styles: `
    :host {
      display: inline-flex;
      flex: none;
    }

    svg {
      width: 24px;
      height: 24px;
      fill: none;
      stroke: currentColor;
      stroke-width: 1.75;
      stroke-linecap: round;
      stroke-linejoin: round;
    }

    :host.filled svg {
      fill: currentColor;
    }
  `,
})
export class Icon {
  readonly name = input.required<IconName>();
  readonly filled = input(false);
  protected readonly path = computed(() => PATHS[this.name()]);
}
