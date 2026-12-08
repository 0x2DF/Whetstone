import { inject } from '@angular/core';
import { CanDeactivateFn } from '@angular/router';
import { Editor } from './editor';

export const leaveEditor: CanDeactivateFn<unknown> = () => inject(Editor).leave();
