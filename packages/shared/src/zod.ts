import * as z from 'zod';

// Zod otherwise tries eval for speed, which the app's content security policy blocks and reports.
// It must be told before any schema is made, so the schemas here import Zod from this file.
z.config({ jitless: true });

export * from 'zod';
