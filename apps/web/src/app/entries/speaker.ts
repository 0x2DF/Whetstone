import { Injectable } from '@angular/core';

/**
 * Reads a word aloud with the browser's own voices, so no audio is stored or downloaded by the app.
 * The Android app replaces this, because its web view cannot speak.
 */
@Injectable({ providedIn: 'root' })
export class Speaker {
  readonly available: boolean = 'speechSynthesis' in window;

  /** Rejects when the word cannot be played. Starting another word stops this one. */
  speak(text: string): Promise<void> {
    return new Promise((resolve, reject) => {
      const utterance = new SpeechSynthesisUtterance(text);
      utterance.lang = 'en-US';
      utterance.onend = () => resolve();
      utterance.onerror = ({ error }) =>
        error === 'interrupted' || error === 'canceled' ? resolve() : reject(new Error(error));
      speechSynthesis.cancel();
      speechSynthesis.speak(utterance);
    });
  }
}
