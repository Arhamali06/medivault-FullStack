import { randomBytes } from 'node:crypto';
import { appendFileSync, readFileSync, writeFileSync } from 'node:fs';

/** npm run setup:secret writes a random BETTER_AUTH_SECRET into .env, without showing it. */
const FILE = '.env';
const text = readFileSync(FILE, 'utf8');
const line = `BETTER_AUTH_SECRET="${randomBytes(32).toString('base64url')}"`;
const existing = /^BETTER_AUTH_SECRET=(.*)$/m.exec(text);

if (existing && existing[1]!.replace(/["'\s]/g, '')) {
  console.log('BETTER_AUTH_SECRET is already set. Nothing was changed.');
} else {
  if (existing) writeFileSync(FILE, text.replace(/^BETTER_AUTH_SECRET=.*$/m, line));
  else
    appendFileSync(
      FILE,
      `${text.endsWith('\n') ? '' : '\n'}\n# Signs the session cookies\n${line}\n`,
    );
  console.log('A new BETTER_AUTH_SECRET was written to .env.');
}
