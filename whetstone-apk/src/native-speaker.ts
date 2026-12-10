import { Injectable } from '@angular/core';
import { TextToSpeech } from '@capacitor-community/text-to-speech';
import type { Speaker } from '../../apps/web/src/app/entries/speaker';

/** Reads a word aloud with the phone's text-to-speech engine, which works offline. */
@Injectable()
export class NativeSpeaker implements Speaker {
  readonly available = true;

  async speak(text: string): Promise<void> {
    await TextToSpeech.stop();
    await TextToSpeech.speak({ text, lang: 'en-US' });
  }
}
