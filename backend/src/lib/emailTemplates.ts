import type { Message } from './email.ts';

/**
 * The emails of MediVault. Email programs ignore style sheets and block pictures, so the design is a
 * table with inline styles and needs no picture. Everybody also gets the same message as plain text.
 */

type Content = Omit<Message, 'to'>;

const TEAL = '#0f766a';
const INK = '#0b3444';
const SOFT = '#54707c';
const FONT = "font-family:'Segoe UI',Roboto,Helvetica,Arial,sans-serif";

const escape = (text: string): string =>
  text
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;');

const paragraph = (html: string, style = ''): string =>
  `<p style="margin:0 0 16px;${FONT};font-size:16px;line-height:1.6;color:${SOFT};${style}">${html}</p>`;

/** `preview` is the grey line that an inbox shows next to the subject. */
const page = (
  title: string,
  preview: string,
  body: string,
  note: string,
): string => `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>${title}</title>
</head>
<body style="margin:0;padding:0;background:#eaf6f3">
<div style="display:none;max-height:0;overflow:hidden">${preview}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#eaf6f3">
<tr><td align="center" style="padding:32px 12px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:520px;background:#ffffff;border-radius:16px;overflow:hidden">
<tr><td align="center" bgcolor="${TEAL}" style="padding:26px 24px;background:${TEAL};${FONT}">
<div style="font-size:26px;font-weight:800;letter-spacing:-0.3px;color:#ffffff">MediVault</div>
<div style="margin-top:4px;font-size:13px;color:#d3f0ea">Your health. Our priority.</div>
</td></tr>
<tr><td align="center" style="padding:36px 28px 20px">
<h1 style="margin:0 0 14px;${FONT};font-size:24px;line-height:1.3;font-weight:800;color:${INK}">${title}</h1>
${body}
</td></tr>
<tr><td align="center" style="padding:0 28px 30px">
<div style="border-top:1px solid #dcebe7;padding-top:20px;${FONT};font-size:13px;line-height:1.6;color:${SOFT}">${note}</div>
</td></tr>
</table>
<p style="margin:18px 0 0;${FONT};font-size:12px;line-height:1.6;color:${SOFT}">This email was sent automatically by MediVault. Please do not reply.</p>
</td></tr>
</table>
</body>
</html>`;

const codeBox = (code: string): string =>
  `<table role="presentation" cellpadding="0" cellspacing="0" style="margin:8px auto 24px"><tr>
<td align="center" bgcolor="#e6f7f3" style="padding:18px 22px 18px 32px;background:#e6f7f3;border:2px solid #19b89d;border-radius:14px;font-family:Consolas,'Courier New',monospace;font-size:36px;line-height:1.2;font-weight:bold;letter-spacing:10px;white-space:nowrap;color:${INK}"><strong>${code}</strong></td>
</tr></table>`;

export const codeEmail = (code: string): Content => ({
  subject: 'Your MediVault verification code',
  text: `Verify your email address

Thank you for signing up to MediVault. Your verification code is:

${code}

Type it on the MediVault page to finish your sign-up. It works for 10 minutes.

Never share this code with anyone. If you did not sign up, ignore this email and no account will be made.`,
  html: page(
    'Verify your email address',
    'Type this code to finish your MediVault sign-up. It works for 10 minutes.',
    paragraph(
      'Thank you for signing up to MediVault. Type this code on the MediVault page to finish your sign-up:',
    ) +
      codeBox(code) +
      paragraph(`The code works for <strong style="color:${INK}">10 minutes</strong>.`),
    'Never share this code with anyone. If you did not sign up, ignore this email and no account will be made.',
  ),
});

export const resetEmail = (url: string): Content => ({
  subject: 'Reset your MediVault password',
  text: `Reset your password

Open this link within one hour to choose a new password:

${url}

If you did not ask for it, ignore this email. Your password stays the same.`,
  html: page(
    'Reset your password',
    'Choose a new password for your MediVault account. The link works for one hour.',
    paragraph('We received a request to reset the password of your MediVault account.') +
      `<table role="presentation" cellpadding="0" cellspacing="0" style="margin:8px auto 24px"><tr>
<td align="center" bgcolor="${TEAL}" style="background:${TEAL};border-radius:999px"><a href="${escape(url)}" style="display:inline-block;padding:15px 34px;${FONT};font-size:16px;font-weight:700;text-decoration:none;color:#ffffff">Choose a new password</a></td>
</tr></table>` +
      paragraph(`The link works once, for <strong style="color:${INK}">one hour</strong>.`) +
      paragraph(
        `Button not working? Copy this address into your browser:<br><a href="${escape(url)}" style="color:${TEAL};word-break:break-all">${escape(url)}</a>`,
        'font-size:13px',
      ),
    'If you did not ask for this, ignore this email. Your password stays the same.',
  ),
});
