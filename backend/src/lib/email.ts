export interface Mailer {
  send(message: { to: string; subject: string; text: string }): Promise<void>;
}

/** Sends email over HTTPS with Resend, because Railway blocks the usual email ports. */
export const resendMailer = (apiKey: string, from: string): Mailer => ({
  async send({ to, subject, text }) {
    const response = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: { Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ from, to: [to], subject, text }),
      signal: AbortSignal.timeout(15_000),
    });
    if (!response.ok) throw new Error(`Resend answered with status ${response.status}.`);
  },
});
