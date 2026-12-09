import { HttpBackend } from '@angular/common/http';
import { bootstrapApplication } from '@angular/platform-browser';
import { App } from '../../apps/web/src/app/app';
import { appConfig } from '../../apps/web/src/app/app.config';
import { LocalBackend } from './local-backend';

// The web app unchanged, with its requests answered on the phone instead of by the server.
bootstrapApplication(App, {
  ...appConfig,
  providers: [...appConfig.providers, { provide: HttpBackend, useClass: LocalBackend }],
}).catch((err) => console.error(err));
