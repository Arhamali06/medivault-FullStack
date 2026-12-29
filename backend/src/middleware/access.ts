import { fromNodeHeaders } from 'better-auth/node';
import type { Request, RequestHandler, Response } from 'express';
import type { Role } from '../generated/prisma/enums.ts';
import type { Database } from '../lib/database.ts';
import { HttpError } from '../lib/httpError.ts';
import { SUSPENDED, type Auth } from '../modules/auth/auth.ts';

/** Who is asking. Read from the session in the database, never from anything the browser claims. */
export interface CurrentUser {
  id: string;
  name: string;
  email: string;
  phone: string;
  role: Role;
  createdAt: Date;
  /** Only for doctors. */
  application: {
    verification: 'PENDING' | 'VERIFIED' | 'REJECTED';
    changesRequested: boolean;
    reason: string;
  } | null;
}

export const currentUser = (res: Response): CurrentUser => {
  const user = res.locals.user as CurrentUser | undefined;
  if (!user) throw new Error('This route is missing its access check.');
  return user;
};

export type Problem = { code: 'CHANGES_REQUESTED' | 'PENDING' | 'REJECTED'; message: string };

/** Why this doctor may not use MediVault yet, or null. */
export function applicationProblem({ application }: CurrentUser): Problem | null {
  if (!application || application.verification === 'VERIFIED') return null;
  const { verification, changesRequested, reason } = application;
  if (verification === 'REJECTED') {
    return {
      code: 'REJECTED',
      message: `Your application as a doctor was rejected.${reason ? ` Reason: ${reason}` : ''}`,
    };
  }
  return changesRequested
    ? { code: 'CHANGES_REQUESTED', message: 'The administrator needs new documents from you.' }
    : {
        code: 'PENDING',
        message: 'Your account is waiting for verification by an administrator.',
      };
}

export interface Access {
  /** Signed in and not suspended. A doctor may still be waiting for verification. */
  signedIn: RequestHandler;
  /** Signed in with one of these roles; a doctor must also be verified. */
  allow: (...roles: Role[]) => RequestHandler;
}

export function createAccess(auth: Auth, database: Database): Access {
  const load = async (req: Request, res: Response): Promise<CurrentUser> => {
    const session = await auth.api.getSession({ headers: fromNodeHeaders(req.headers) });
    const user =
      session &&
      (await database.user.findUnique({
        where: { id: session.user.id },
        select: {
          id: true,
          name: true,
          email: true,
          phone: true,
          role: true,
          banned: true,
          createdAt: true,
          doctor: {
            select: {
              verification: true,
              application: { select: { stage: true, reason: true } },
            },
          },
        },
      }));
    if (!user) throw new HttpError(401, 'SIGNED_OUT', 'Sign in to continue.');
    // Another tab may have signed in as somebody else: then this page must not act for them.
    const expected = req.headers['x-user-id'];
    if (expected && expected !== user.id) {
      throw new HttpError(401, 'OTHER_USER', 'Somebody else signed in with this browser.');
    }
    if (user.banned) throw new HttpError(403, 'ACCOUNT_BLOCKED', SUSPENDED);
    const { doctor, banned: _, ...person } = user;
    const found: CurrentUser = {
      ...person,
      application: doctor && {
        verification: doctor.verification,
        changesRequested: doctor.application?.stage === 'CHANGES_REQUESTED',
        reason: doctor.application?.reason ?? '',
      },
    };
    // A doctor without a doctor's profile is never treated as verified.
    if (found.role === 'doctor' && !doctor) {
      throw new HttpError(403, 'ACCOUNT_BLOCKED', 'This account no longer exists.');
    }
    res.locals.user = found;
    return found;
  };
  return {
    signedIn: async (req, res, next) => {
      await load(req, res);
      next();
    },
    allow:
      (...roles) =>
      async (req, res, next) => {
        const user = await load(req, res);
        if (!roles.includes(user.role)) {
          throw new HttpError(403, 'FORBIDDEN', 'You do not have access to this.');
        }
        const problem = applicationProblem(user);
        if (problem) throw new HttpError(403, problem.code, problem.message);
        next();
      },
  };
}

/**
 * Only the MediVault website may change something. Browsers send the address of the page along, so
 * another website cannot use the cookie of somebody who is signed in.
 */
export const sameOrigin =
  (frontendUrl: string): RequestHandler =>
  (req, _res, next) => {
    const isChange = !['GET', 'HEAD', 'OPTIONS'].includes(req.method);
    if (isChange && req.headers.origin !== new URL(frontendUrl).origin) {
      throw new HttpError(403, 'WRONG_ORIGIN', 'This request did not come from MediVault.');
    }
    next();
  };
