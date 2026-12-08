import { Component } from '@angular/core';

/** Stands in for a view that is not built yet. */
@Component({
  selector: 'app-empty-page',
  template: '<p>Nothing to show here yet.</p>',
  styles: 'p { color: var(--mat-sys-on-surface-variant); }',
})
export class EmptyPage {}
