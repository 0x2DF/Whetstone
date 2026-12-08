import type { Request, RequestHandler, Response } from 'express';
import type { Db } from '../db.js';
import { findUserById } from '../queries/users.js';
import { HttpError } from './errors.js';

declare module 'express-session' {
  interface SessionData {
    userId: number;
  }
}

/** Cookies are shared by every port of a host name, hence a name of our own. */
export const SESSION_COOKIE = 'whetstone.sid';

export function startSession(req: Request, userId: number): Promise<void> {
  return new Promise((resolve, reject) => {
    // A new session id at sign-in, so one planted beforehand is useless.
    req.session.regenerate((error) => {
      if (error) return reject(error);
      req.session.userId = userId;
      resolve();
    });
  });
}

export function endSession(req: Request): Promise<void> {
  return new Promise((resolve, reject) => {
    req.session.destroy((error) => (error ? reject(error) : resolve()));
  });
}

/** Signed in, and the user still exists. */
export function requireUser(db: Db): RequestHandler {
  return async (req, res, next) => {
    const { userId } = req.session;
    const user = userId === undefined ? undefined : await findUserById(db, userId);
    if (!user) {
      if (userId !== undefined) await endSession(req);
      throw new HttpError(401, 'Not signed in');
    }
    res.locals['user'] = user;
    next();
  };
}

/** The signed-in user. The id comes from the session, never from the request. */
export function currentUser(res: Response): { id: number; email: string } {
  return res.locals['user'] as { id: number; email: string };
}
