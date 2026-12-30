import { readEnv } from '../src/config/env.ts';
import { mailerFrom } from '../src/lib/email.ts';

/**
 * npm run setup:email sends a test email to your own address (SMTP_USER), or to another one:
 * npm run setup:email -- somebody@example.com
 */
const env = readEnv();
const mailer = mailerFrom(env);
const to = process.argv[2] ?? env.SMTP_USER;
if (!mailer) throw new Error('Set SMTP_USER and SMTP_PASSWORD in backend/.env first.');
if (!to) throw new Error('Say where to send it: npm run setup:email -- you@example.com');

try {
  await mailer.send({
    to,
    subject: 'MediVault can send emails',
    text: 'This is a test. Sign-up codes and password links will arrive like this.',
  });
  console.log(`Sent to ${to}. Look in the inbox, and in Spam.`);
} catch (error) {
  const { code, message } = error as { code?: string; message: string };
  console.error(
    code === 'EAUTH'
      ? 'The mailbox refused the sign-in. SMTP_PASSWORD must be a 16-letter app password, not your normal password.'
      : `The email was not sent: ${message}`,
  );
  process.exitCode = 1;
}
