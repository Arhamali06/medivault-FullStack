import { createTransport } from 'nodemailer';
import type { Env } from '../config/env.ts';

export interface Message {
  to: string;
  subject: string;
  text: string;
  /** The same message with a design. */
  html: string;
}

export interface Mailer {
  send(message: Message): Promise<void>;
}

/** Sends email through a normal mailbox, such as a Gmail account with an app password. */
export function smtpMailer(host: string, port: number, user: string, password: string): Mailer {
  const transport = createTransport({
    host,
    port,
    secure: port === 465,
    requireTLS: true, // never sends the password or a code unencrypted
    auth: { user, pass: password },
    connectionTimeout: 15_000,
    greetingTimeout: 15_000,
    socketTimeout: 20_000,
  });
  return {
    async send(message) {
      await transport.sendMail({ from: { name: 'MediVault', address: user }, ...message });
    },
  };
}

/** Sends email over HTTPS with Resend, for hosting services that block the usual email ports. */
export const resendMailer = (apiKey: string, from: string): Mailer => ({
  async send({ to, subject, text, html }) {
    const response = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: { Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ from, to: [to], subject, text, html }),
      signal: AbortSignal.timeout(15_000),
    });
    if (!response.ok) throw new Error(`Resend answered with status ${response.status}.`);
  },
});

/** The email service of the settings, or null when none is set up. */
export function mailerFrom(env: Env): Mailer | null {
  if (env.RESEND_API_KEY && env.EMAIL_FROM) return resendMailer(env.RESEND_API_KEY, env.EMAIL_FROM);
  if (env.SMTP_USER && env.SMTP_PASSWORD) {
    return smtpMailer(env.SMTP_HOST, env.SMTP_PORT, env.SMTP_USER, env.SMTP_PASSWORD);
  }
  return null;
}
