import { extname, join } from 'node:path';
import express, { type Express } from 'express';
import session from 'express-session';
import helmet from 'helmet';
import type { Db } from './db.js';
import { csrfProtection } from './http/csrf.js';
import { onError } from './http/errors.js';
import { requireUser, SESSION_COOKIE } from './http/session.js';
import { authRoutes } from './routes/auth.js';
import { healthRoutes } from './routes/health.js';
import { meRoutes } from './routes/me.js';
import { phraseRoutes } from './routes/phrases.js';
import { practiceRoutes } from './routes/practice.js';
import { wordRoutes } from './routes/words.js';

export interface AppOptions {
  db: Db;
  webRoot: string;
  sessionStore: session.Store;
  sessionSecret: string;
  appOrigins: string[];
  cookieSecure: boolean;
  trustProxy: number;
}

export function createApp(options: AppOptions): Express {
  const { db, webRoot } = options;
  const app = express();
  app.set('trust proxy', options.trustProxy);
  // HSTS covers every port on a host name, so on localhost it would break other local apps.
  app.use(helmet({ strictTransportSecurity: false }));

  // Before the session, so it still answers when the database is down.
  app.use('/api', healthRoutes(db));

  app.use(
    '/api',
    csrfProtection(options.appOrigins),
    express.json(),
    session({
      name: SESSION_COOKIE,
      store: options.sessionStore,
      secret: options.sessionSecret,
      resave: false,
      saveUninitialized: false,
      rolling: true,
      cookie: {
        httpOnly: true,
        secure: options.cookieSecure,
        sameSite: 'lax',
        maxAge: 30 * 24 * 60 * 60 * 1000,
      },
    }),
  );

  const signedIn = requireUser(db);
  app.use('/api/auth', authRoutes(db));
  app.use('/api/me', signedIn, meRoutes(db));
  app.use('/api/words', signedIn, wordRoutes(db));
  app.use('/api/phrases', signedIn, phraseRoutes(db));
  app.use('/api/practice', signedIn, practiceRoutes(db));
  app.use('/api', (_req, res) => {
    res.status(404).json({ error: 'Not found' });
  });

  app.use(express.static(webRoot));
  // Angular handles its own routes, so any other page address gets index.html.
  app.use((req, res, next) => {
    if (req.method !== 'GET' || extname(req.path)) return next();
    res.sendFile(join(webRoot, 'index.html'));
  });

  app.use(onError);
  return app;
}
