import { httpResource } from '@angular/common/http';
import { Component } from '@angular/core';
import { healthSchema } from '@whetstone/shared';

@Component({
  selector: 'app-root',
  templateUrl: './app.html',
  styleUrl: './app.scss',
})
export class App {
  protected readonly health = httpResource(() => '/api/health', {
    parse: (body) => healthSchema.parse(body),
  });
}
