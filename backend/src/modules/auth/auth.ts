import { randomUUID } from 'node:crypto';
import { betterAuth } from 'better-auth';
import { APIError, createAuthMiddleware } from 'better-auth/api';
import { prismaAdapter } from 'better-auth/adapters/prisma';
import type { Logger } from 'pino';
import type { Database } from '../../lib/database.ts';
import type { Mailer } from '../../lib/email.ts';
import { Events } from '../../lib/events.ts';
import * as rules from '../../lib/rules.ts';
import { inTransaction } from '../../lib/transaction.ts';

export const SUSPENDED =
  'Your account has been suspended. Please contact the MediVault administrator.';

export interface AuthOptions {
  database: Database;
  secret: string;
  apiUrl: string;
  frontendUrl: string;
  /** Null = email is not set up, so a password cannot be reset by email. */
  mailer: Mailer | null;
  logger: Logger;
  isProduction: boolean;
  /** Off in tests, which sign in many times. */
  limitRequests: boolean;
}

/** Signing in and out, sessions and passwords. Signing up is in modules/applications. */
export function createAuth(options: AuthOptions) {
  const { database, mailer, logger, isProduction } = options;
  return betterAuth({
    appName: 'MediVault',
    baseURL: options.apiUrl,
    basePath: '/api/auth',
    secret: options.secret,
    trustedOrigins: [new URL(options.frontendUrl).origin],
    telemetry: { enabled: false },
    logger: { level: 'error' },
    database: prismaAdapter(database, { provider: 'postgresql', transaction: true }),
    emailAndPassword: {
      enabled: true,
      // People sign up through our own routes, which save the account and the person together.
      disableSignUp: true,
      minPasswordLength: 8,
      maxPasswordLength: 128,
      revokeSessionsOnPasswordReset: true,
      resetPasswordTokenExpiresIn: 3600,
      ...(mailer && {
        // Not awaited: the time it takes would tell whether an account exists.
        sendResetPassword: async ({ user, url }: { user: { email: string }; url: string }) => {
          mailer
            .send({
              to: user.email,
              subject: 'Reset your MediVault password',
              text: `Open this link within one hour to choose a new password:\n\n${url}\n\nIf you did not ask for it, ignore this email.`,
            })
            .catch((error: unknown) => logger.error({ err: error }, 'An email was not sent'));
        },
      }),
    },
    user: {
      additionalFields: {
        role: { type: 'string', input: false },
        banned: { type: 'boolean', input: false },
        phone: { type: 'string', input: false },
      },
    },
    // Read from the database on every request, so ending a session works at once.
    session: { expiresIn: 7 * 86_400, updateAge: 86_400, cookieCache: { enabled: false } },
    // The profile is changed through our own routes, which check every field.
    disabledPaths: ['/update-user', '/sign-up/email'],
    rateLimit: {
      enabled: options.limitRequests,
      window: 60,
      max: 120,
      customRules: {
        '/sign-in/email': { window: 60, max: 8 },
        '/change-password': { window: 60, max: 5 },
        '/request-password-reset': { window: 300, max: 3 },
        '/reset-password': { window: 60, max: 5 },
      },
    },
    advanced: {
      cookiePrefix: 'medivault',
      useSecureCookies: isProduction,
      defaultCookieAttributes: { httpOnly: true, sameSite: 'lax' },
      // Set by Railway; a browser cannot choose it.
      ipAddress: { ipAddressHeaders: ['x-real-ip'] },
      database: { generateId: () => randomUUID() },
    },
    hooks: {
      before: createAuthMiddleware(async (context) => {
        if (!['/change-password', '/reset-password'].includes(context.path)) return;
        const result = rules.password.safeParse(context.body?.newPassword);
        if (!result.success) {
          throw new APIError('BAD_REQUEST', {
            code: 'WEAK_PASSWORD',
            message: result.error.issues[0]?.message ?? 'Choose another password.',
          });
        }
      }),
    },
    databaseHooks: {
      session: {
        create: {
          /** Runs after the password was found to be right. */
          before: async (session) => {
            const user = await database.user.findUnique({ where: { id: session.userId } });
            if (!user?.banned) return;
            const text = `${user.name} tried to sign in to an account that is not allowed to.`;
            await inTransaction(database, (tx) =>
              new Events()
                .audit('SIGN_IN_BLOCKED', text, user.id)
                .adminNotice('SECURITY', 'Unusual account activity', text, user.id)
                .save(tx),
            );
            throw new APIError('FORBIDDEN', { code: 'ACCOUNT_BLOCKED', message: SUSPENDED });
          },
          after: async (session) => {
            await database.user.update({
              where: { id: session.userId },
              data: { lastLoginAt: new Date() },
            });
          },
        },
      },
    },
  });
}

export type Auth = ReturnType<typeof createAuth>;
