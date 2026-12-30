import { existsSync, readFileSync, rmSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { parse } from 'dotenv';
import EmbeddedPostgres from 'embedded-postgres';
import { createApp } from '../src/app.ts';
import { aiServiceAt } from '../src/lib/aiService.ts';
import { createDatabase } from '../src/lib/database.ts';
import type { Mailer } from '../src/lib/email.ts';
import { createLogger } from '../src/lib/logger.ts';
import { folderStorage } from '../src/lib/storage.ts';
import { createAuth } from '../src/modules/auth/auth.ts';
import { createSummaries } from '../src/modules/records/summaries.service.ts';

/**
 * npm run dev:local starts the whole API with a database and file folder of its own, without internet
 * or .env. Everything is deleted when it stops, so it is safe for trying things out.
 */

process.env.TZ = 'Asia/Karachi';
const ADMIN_PASSWORD = 'Local-admin-1'; // only opens this throw-away copy
const PORT = 4000;
const FRONTEND = 'http://localhost:5173';
const DATABASE_PORT = 54329;

const folder = join(tmpdir(), 'medivault-local');
rmSync(folder, { recursive: true, force: true }); // left over when it was closed by force
const postgres = new EmbeddedPostgres({
  databaseDir: join(folder, 'data'),
  port: DATABASE_PORT,
  user: 'postgres',
  password: 'local',
  persistent: false,
  initdbFlags: ['--encoding=UTF8', '--locale=C'],
  onLog: () => undefined,
});
await postgres.initialise();
await postgres.start();
await postgres.createDatabase('medivault');
const url = `postgresql://postgres:local@127.0.0.1:${DATABASE_PORT}/medivault`;
execFileSync(process.execPath, ['node_modules/prisma/build/index.js', 'migrate', 'deploy'], {
  env: { ...process.env, DATABASE_URL: url },
  stdio: 'pipe',
});

const { addSampleData } = await import('../prisma/sampleData.ts');
const database = createDatabase({ DATABASE_URL: url });
await addSampleData(database, ADMIN_PASSWORD);

const logger = createLogger();
/** Shows the email instead of sending it. */
const mailer: Mailer = {
  send: async ({ to, subject, text }) => console.log(`\nEmail to ${to}: ${subject}\n${text}\n`),
};
/** Used when it is set up and running in another terminal. */
const AI_SETTINGS = '../ai-service/.env';
const aiKey = existsSync(AI_SETTINGS) && parse(readFileSync(AI_SETTINGS)).AI_SERVICE_KEY;
const ai = aiKey ? aiServiceAt('http://127.0.0.1:8000', aiKey) : null;
const storage = folderStorage(join(folder, 'files'));
const auth = createAuth({
  database,
  mailer,
  google: null,
  logger,
  secret: 'only-for-the-local-throw-away-copy',
  apiUrl: `http://localhost:${PORT}`,
  frontendUrl: FRONTEND,
  isProduction: false,
  limitRequests: false,
});
const app = createApp({
  auth,
  database,
  logger,
  storage,
  mailer,
  ai,
  summaries: ai && createSummaries({ database, storage, logger, ai }),
  hasGoogle: false,
  frontendUrl: FRONTEND,
  limitRequests: false,
});
const server = app.listen(PORT, () => {
  console.log(`Local MediVault API: http://localhost:${PORT}`);
  console.log(`Administrator: admin@medivault.com / ${ADMIN_PASSWORD}`);
});

let stopping = false;
async function stop(): Promise<void> {
  if (stopping) return;
  stopping = true;
  server.close();
  await database.$disconnect();
  await postgres.stop();
  rmSync(folder, { recursive: true, force: true });
  process.exit(0);
}
process.once('SIGINT', () => void stop());
process.once('SIGTERM', () => void stop());
