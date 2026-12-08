import { Component } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatDialogModule } from '@angular/material/dialog';

/** Closes with true when the changes are to be thrown away. */
@Component({
  selector: 'app-discard-dialog',
  imports: [MatButtonModule, MatDialogModule],
  template: `
    <h2 mat-dialog-title>Discard changes?</h2>
    <mat-dialog-content>What you typed has not been saved.</mat-dialog-content>
    <mat-dialog-actions align="end">
      <button mat-button type="button" [mat-dialog-close]="false">Keep editing</button>
      <button mat-flat-button type="button" [mat-dialog-close]="true">Discard</button>
    </mat-dialog-actions>
  `,
  styles: 'button { min-height: 48px; }',
})
export class DiscardDialog {}
