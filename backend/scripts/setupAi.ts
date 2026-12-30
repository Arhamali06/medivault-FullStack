import { appendFileSync, existsSync, readFileSync, writeFileSync } from 'node:fs';
import { parse } from 'dotenv';

/** npm run setup:ai copies the key of ../ai-service/.env into .env, without showing it. */
const FILE = '.env';
const SOURCE = '../ai-service/.env';

if (!existsSync(FILE) || !existsSync(SOURCE)) {
  console.error(
    existsSync(FILE)
      ? 'There is no ai-service/.env yet. Follow "First setup" in ai-service/README.md.'
      : 'There is no backend/.env yet. Follow "First setup" in README.md.',
  );
  process.exit(1);
}
const key = parse(readFileSync(SOURCE)).AI_SERVICE_KEY;
if (!key) {
  console.error('ai-service/.env has no AI_SERVICE_KEY.');
  process.exit(1);
}
let text = readFileSync(FILE, 'utf8');
const current = parse(text);
const values = {
  AI_SERVICE_URL: current.AI_SERVICE_URL || 'http://127.0.0.1:8000',
  AI_SERVICE_KEY: key,
};
let added = '';
for (const [name, value] of Object.entries(values)) {
  const line = `${name}="${value}"`;
  const existing = new RegExp(`^${name}=.*$`, 'm');
  if (existing.test(text)) text = text.replace(existing, () => line);
  else added += `${line}\n`;
}
writeFileSync(FILE, text);
if (added) {
  appendFileSync(FILE, `${text.endsWith('\n') ? '' : '\n'}\n# Reads uploaded documents\n${added}`);
}
console.log('The backend knows the AI service now. Restart it with "npm run dev".');
