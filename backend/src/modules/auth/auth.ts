import { randomUUID } from 'node:crypto';
import { betterAuth } from 'better-auth';
import { APIError, createAuthMiddleware } from 'better-auth/api';
import { prismaAdapter } from 'better-auth/adapters/prisma';
import type { Logger } from 'pino';
import type { Database } from '../../lib/database.ts';
import type { Mailer } from '../../lib/email.ts';
import { resetEmail } from '../../lib/emailTemplates.ts';
import { Events } from '../../lib/events.ts';
import * as rules from '../../lib/rules.ts';
import { inTransaction } from '../../lib/transaction.ts';
import { checkGooglePerson, completePatient, googleProvider, type GoogleKeys } from './google.ts';

export const SUSPENDED =
  'Your account has been suspended. Please contact the MediVault administrator.';

export interface AuthOptions {
  database: Database;
  secret: string;
  apiUrl: string;
  frontendUrl: string;
  /** Null = email is not set up, so a password cannot be reset by email. */
  mailer: Mailer | null;
  /** Null = nobody can sign in with Google. */
  google: GoogleKeys | null;
  logger: Logger;
  isProduction: boolean;
  /** Off in tests, which sign in many times. */
  limitRequests: boolean;
}

/** Signing in and out, sessions and passwords. Signing up is in modules/applications. */
export function createAuth(options: AuthOptions) {
  const { database, mailer, google, logger, isProduction } = options;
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
      // The link came to this address and the old password is gone, so the address is really theirs.
      onPasswordReset: async ({ user }) => {
        await database.user.update({ where: { id: user.id }, data: { emailVerified: true } });
      },
      ...(mailer && {
        // Not awaited: the time it takes would tell whether an account exists.
        sendResetPassword: async ({ user, url }: { user: { email: string }; url: string }) => {
          mailer
            .send({ to: user.email, ...resetEmail(url) })
            .catch((error: unknown) => logger.error({ err: error }, 'An email was not sent'));
        },
      }),
    },
    ...(google && { socialProviders: { google: googleProvider(google) } }),
    // Google is only asked who somebody is, so nothing it hands out is updated or kept.
    account: { updateAccountOnSignIn: false },
    onAPIError: { errorURL: `${new URL(options.frontendUrl).origin}/login` },
    user: {
      validateUserInfo: checkGooglePerson(database),
      additionalFields: {
        role: { type: 'string', input: false },
        banned: { type: 'boolean', input: false },
        phone: { type: 'string', input: false },
      },
    },
    // Read from the database on every request, so ending a session works at once.
    session: { expiresIn: 7 * 86_400, updateAge: 86_400, cookieCache: { enabled: false } },
    // The profile is changed through our own routes, which check every field.
    disabledPaths: [
      '/update-user',
      '/sign-up/email',
      '/link-social',
      '/unlink-account',
      '/get-access-token',
      '/refresh-token',
      '/account-info',
    ],
    rateLimit: {
      enabled: options.limitRequests,
      window: 60,
      max: 120,
      customRules: {
        '/sign-in/email': { window: 60, max: 8 },
        '/sign-in/social': { window: 60, max: 10 },
        '/change-password': { window: 60, max: 5 },
        '/request-password-reset': { window: 300, max: 3 },
        '/reset-password': { window: 60, max: 5 },
      },
    },
    advanced: {
      cookiePrefix: 'medivault',
      useSecureCookies: isProduction,
      // Better Auth would leave this check out in tests.
      disableOriginCheck: false,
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
      account: {
        create: {
          before: async (account) => ({
            data: { ...account, accessToken: null, refreshToken: null, idToken: null },
          }),
        },
      },
      session: {
        create: {
          /** Runs after the password, or the answer of Google, was found to be right. */
          before: async (session) => {
            const user = await database.user.findUnique({ where: { id: session.userId } });
            if (!user?.banned) {
              if (user?.role === 'patient') await completePatient(database, user);
              return;
            }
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
