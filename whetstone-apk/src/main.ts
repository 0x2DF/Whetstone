import { HttpBackend } from '@angular/common/http';
import { bootstrapApplication } from '@angular/platform-browser';
import { App } from '../../apps/web/src/app/app';
import { appConfig } from '../../apps/web/src/app/app.config';
import { Speaker } from '../../apps/web/src/app/entries/speaker';
import { LocalBackend } from './local-backend';
import { NativeSpeaker } from './native-speaker';

// The web app unchanged, with its requests answered on the phone instead of by the server,
// and words read aloud by the phone instead of by the web view.
bootstrapApplication(App, {
  ...appConfig,
  providers: [
    ...appConfig.providers,
    { provide: HttpBackend, useClass: LocalBackend },
    { provide: Speaker, useClass: NativeSpeaker },
  ],
}).catch((err) => console.error(err));
