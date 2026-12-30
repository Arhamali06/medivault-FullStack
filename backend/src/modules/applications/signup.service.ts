import { randomInt } from 'node:crypto';
import { hashPassword, verifyPassword } from 'better-auth/crypto';
import type { Prisma } from '../../generated/prisma/client.ts';
import type { Signup } from '../../generated/prisma/client.ts';
import { discardFiles, type Context } from '../../lib/context.ts';
import { HttpError, invalid } from '../../lib/httpError.ts';
import { BUCKETS } from '../../lib/storage.ts';
import { inTransaction, type Transaction } from '../../lib/transaction.ts';

/**
 * A sign-up waits in its own table until the person types the code that was emailed to them. Only then
 * is the account made, so nobody can use an address that does not exist or is not theirs.
 */

const MINUTE = 60_000;
const CODE_LIFETIME = 10 * MINUTE;
const RESEND_AFTER = MINUTE;
const MAX_TRIES = 5;
const MAX_CODES = 5;
/** Codes sent to one address in an hour, so nobody can fill the inbox of somebody else. */
const MAX_PER_ADDRESS = 8;
const SIGNUP_LIFETIME = 24 * 60 * MINUTE;

export interface NewSignup {
  id: string;
  role: 'patient' | 'doctor';
  email: string;
  passwordHash: string;
  /** The checked form, without the password. */
  details: object;
  /** Files of a doctor that are already in the storage. */
  documents: { storageKey: string }[];
}

const newCode = (): string => String(randomInt(1_000_000)).padStart(6, '0');

export function requireMailer({ mailer }: Pick<Context, 'mailer'>) {
  if (mailer) return mailer;
  throw new HttpError(
    503,
    'EMAIL_OFF',
    'MediVault cannot send emails yet, so no new account can be made. Please contact the administrator.',
  );
}

async function sendCode(context: Context, email: string, code: string): Promise<void> {
  try {
    await requireMailer(context).send({
      to: email,
      subject: 'Your MediVault verification code',
      text: `Your MediVault verification code is:\n\n${code}\n\nType it on the MediVault page to finish your sign-up. It works for 10 minutes.\n\nNever share this code. If you did not sign up, ignore this email and no account will be made.`,
    });
  } catch (error) {
    if (error instanceof HttpError) throw error;
    context.logger.error({ err: error }, 'A verification code was not sent');
    const message = 'We could not send an email to this address. Check it, or try again later';
    throw new HttpError(502, 'EMAIL_FAILED', `${message}.`, { email: message });
  }
}

/** Keeps the sign-up and emails its code. Nothing stays behind when the email cannot be sent. */
export async function startSignup(context: Context, signup: NewSignup): Promise<void> {
  const { database } = context;
  const recent = await database.signup.aggregate({
    where: { email: signup.email, createdAt: { gt: new Date(Date.now() - 60 * MINUTE) } },
    _sum: { codesSent: true },
  });
  if ((recent._sum.codesSent ?? 0) >= MAX_PER_ADDRESS) {
    const message = 'Too many codes were sent to this address. Try again in an hour';
    throw new HttpError(429, 'TOO_MANY', `${message}.`, { email: message });
  }
  const code = newCode();
  await database.signup.create({
    data: {
      ...signup,
      details: signup.details as Prisma.InputJsonObject,
      documents: signup.documents as unknown as Prisma.InputJsonArray,
      codeHash: await hashPassword(code),
      codeExpiresAt: new Date(Date.now() + CODE_LIFETIME),
    },
  });
  try {
    await sendCode(context, signup.email, code);
  } catch (error) {
    await database.signup.deleteMany({ where: { id: signup.id } });
    throw error;
  }
}

const gone = () =>
  new HttpError(404, 'SIGNUP_GONE', 'This sign-up has expired. Please register again.');

export async function resendCode(context: Context, id: string): Promise<void> {
  const { database } = context;
  requireMailer(context);
  const signup = await database.signup.findUnique({ where: { id } });
  if (!signup) throw gone();
  if (signup.codesSent >= MAX_CODES) {
    throw new HttpError(
      429,
      'NO_MORE_CODES',
      'We already sent 5 codes. Please register again to get a new one.',
    );
  }
  const code = newCode();
  // Two clicks at the same moment send one email.
  const { count } = await database.signup.updateMany({
    where: {
      id,
      codesSent: signup.codesSent,
      codeSentAt: { lte: new Date(Date.now() - RESEND_AFTER) },
    },
    data: {
      codeHash: await hashPassword(code),
      codeSentAt: new Date(),
      codeExpiresAt: new Date(Date.now() + CODE_LIFETIME),
      codesSent: { increment: 1 },
      tries: 0,
    },
  });
  if (!count) {
    throw new HttpError(429, 'TOO_SOON', 'Wait a minute before you ask for another code.');
  }
  try {
    await sendCode(context, signup.email, code);
  } catch (error) {
    // The person may try again at once.
    await database.signup.updateMany({
      where: { id },
      data: { codeSentAt: new Date(0), codesSent: signup.codesSent },
    });
    throw error;
  }
}

/** Counts the try before looking at the code, so guessing many at the same moment does not help. */
async function checkCode({ database }: Context, id: string, code: string): Promise<Signup> {
  const [signup] = await database.signup.updateManyAndReturn({
    where: { id, tries: { lt: MAX_TRIES }, codeExpiresAt: { gt: new Date() } },
    data: { tries: { increment: 1 } },
  });
  if (!signup) {
    const found = await database.signup.findUnique({ where: { id } });
    if (!found) throw gone();
    const message =
      found.tries >= MAX_TRIES
        ? 'Too many wrong codes. Ask for a new code'
        : 'This code has expired. Ask for a new code';
    throw invalid(`${message}.`, { code: message });
  }
  if (await verifyPassword({ hash: signup.codeHash, password: code })) return signup;
  const left = MAX_TRIES - signup.tries;
  const message = left
    ? `This code is not right. You can try ${left} more ${left === 1 ? 'time' : 'times'}`
    : 'Too many wrong codes. Ask for a new code';
  throw invalid(`${message}.`, { code: message });
}

const keysOf = ({ documents }: Signup): string[] =>
  (documents as unknown as NewSignup['documents']).map(({ storageKey }) => storageKey);

/** Deletes waiting sign-ups with their files. */
async function removeSignups(
  context: Pick<Context, 'database' | 'storage' | 'logger'>,
  where: Prisma.SignupWhereInput,
): Promise<void> {
  const { database } = context;
  for (const signup of await database.signup.findMany({ where })) {
    // Not deleted here = just confirmed, so its files belong to an account now.
    const { count } = await database.signup.deleteMany({ where: { id: signup.id } });
    if (count) await discardFiles(context, BUCKETS.documents, keysOf(signup));
  }
}

/** Checks the code and lets `create` make the account. */
export async function confirmSignup(
  context: Context,
  id: string,
  code: string,
  create: (tx: Transaction, signup: Signup) => Promise<void>,
): Promise<void> {
  const signup = await checkCode(context, id, code);
  await inTransaction(context.database, async (tx) => {
    const { count } = await tx.signup.deleteMany({ where: { id } });
    if (!count) throw gone();
    await create(tx, signup);
  });
  // The account exists now, so a problem with older sign-ups for this address must not look like one.
  await removeSignups(context, { email: signup.email }).catch((error: unknown) =>
    context.logger.error({ err: error }, 'Old sign-ups were not deleted'),
  );
}

/** Forgets sign-ups that were never confirmed. Runs every hour. */
export const removeOldSignups = (
  context: Pick<Context, 'database' | 'storage' | 'logger'>,
): Promise<void> =>
  removeSignups(context, { createdAt: { lt: new Date(Date.now() - SIGNUP_LIFETIME) } });
