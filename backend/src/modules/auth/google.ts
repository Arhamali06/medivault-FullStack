import type { BetterAuthOptions } from 'better-auth';
import type { Database } from '../../lib/database.ts';
import { Events } from '../../lib/events.ts';
import { fullName } from '../../lib/rules.ts';
import { inTransaction } from '../../lib/transaction.ts';

/**
 * "Continue with Google", for patients only. Google has already checked the email address, so no code
 * is needed. What Google does not tell, such as the phone number, is added later in the Settings.
 */

export interface GoogleKeys {
  clientId: string;
  clientSecret: string;
}

/** Null while the keys are not in .env; then the website does not show the button. */
export const googleKeysFrom = (env: {
  GOOGLE_CLIENT_ID?: string | undefined;
  GOOGLE_CLIENT_SECRET?: string | undefined;
}): GoogleKeys | null =>
  env.GOOGLE_CLIENT_ID && env.GOOGLE_CLIENT_SECRET
    ? { clientId: env.GOOGLE_CLIENT_ID, clientSecret: env.GOOGLE_CLIENT_SECRET }
    : null;

/** A Google name can hold numbers or emoji, which the profile form would refuse. */
export function nameFrom(googleName: unknown): string {
  const letters = String(googleName ?? '')
    .replace(/[^\p{L}\s.'-]/gu, '')
    .replace(/^[^\p{L}]+/u, '')
    .replace(/\s+/g, ' ')
    .slice(0, 100);
  const result = fullName.safeParse(letters);
  return result.success ? result.data : 'New Patient';
}

export const googleProvider = (keys: GoogleKeys) => ({
  ...keys,
  prompt: 'select_account' as const,
  includeGrantedScopes: false,
  // The photo stays at Google: patients have no picture in MediVault.
  mapProfileToUser: ({ name }: { name?: string }) => ({ name: nameFrom(name), image: undefined }),
});

type CheckPerson = NonNullable<NonNullable<BetterAuthOptions['user']>['validateUserInfo']>;

/** Runs before somebody from Google gets an account, is connected to one, or signs in. */
export const checkGooglePerson =
  (database: Database): CheckPerson =>
  async ({ user, source }) => {
    if (source.method !== 'oauth' || source.action === 'create-user') {
      return source.method === 'oauth' && !user.emailVerified
        ? { error: 'email_not_verified' }
        : undefined;
    }
    const account = await database.user.findUnique({
      where: { id: String(user.id) },
      select: { role: true },
    });
    return account?.role === 'patient' ? undefined : { error: 'patients_only' };
  };

/**
 * Somebody who came through Google has an account but no patient yet. Done at every sign-in, so it is
 * made up for if it failed the first time.
 */
export const completePatient = (
  database: Database,
  { id, name }: { id: string; name: string },
): Promise<void> =>
  inTransaction(database, async (tx) => {
    // Looked up first, because even a refused insert would use up a patient number.
    if (await tx.patient.findUnique({ where: { id }, select: { id: true } })) return;
    const { count } = await tx.patient.createMany({ data: [{ id }], skipDuplicates: true });
    if (!count) return;
    await new Events()
      .audit('PATIENT_REGISTERED', `${name} joined MediVault.`, id)
      .adminNotice('USER', 'New patient registration', `${name} created a patient account.`, id)
      .save(tx);
  });
