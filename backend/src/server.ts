import { createApp } from './app.ts';
import { readEnv } from './config/env.ts';
import { aiServiceFrom } from './lib/aiService.ts';
import { createDatabase } from './lib/database.ts';
import { mailerFrom } from './lib/email.ts';
import { createLogger } from './lib/logger.ts';
import { folderStorage, supabaseStorage } from './lib/storage.ts';
import { removeOldSignups } from './modules/applications/signup.service.ts';
import { createAuth } from './modules/auth/auth.ts';
import { googleKeysFrom } from './modules/auth/google.ts';
import { createSummaries } from './modules/records/summaries.service.ts';

const env = readEnv();
const logger = createLogger();
const database = createDatabase(env);
const mailer = mailerFrom(env);
if (!mailer) {
  logger.warn('Email is not set up in .env, so nobody can sign up or reset a password.');
}
const ai = aiServiceFrom(env);
if (!ai) logger.warn('The AI service is not set up in .env, so no details are suggested.');
const useSupabase = env.SUPABASE_URL && env.SUPABASE_SECRET_KEY;
const storage = useSupabase
  ? supabaseStorage(env.SUPABASE_URL!, env.SUPABASE_SECRET_KEY!)
  : folderStorage('.files');
if (!useSupabase) {
  logger.warn('Files are kept in backend/.files, because SUPABASE_SECRET_KEY is not set.');
}

const summaries = ai && createSummaries({ database, storage, logger, ai });
const google = googleKeysFrom(env);
const auth = createAuth({
  database,
  mailer,
  google,
  logger,
  secret: env.BETTER_AUTH_SECRET,
  apiUrl: env.API_URL,
  frontendUrl: env.FRONTEND_URL,
  isProduction: env.NODE_ENV === 'production',
  limitRequests: true,
});
const app = createApp({
  auth,
  database,
  storage,
  mailer,
  ai,
  summaries,
  hasGoogle: Boolean(google),
  logger,
  frontendUrl: env.FRONTEND_URL,
  limitRequests: true,
});

const server = app.listen(env.PORT, (error) => {
  if (error) throw error;
  logger.info(`MediVault API is running on http://localhost:${env.PORT}`);
});

/** Sign-ups whose code was never typed do not stay. */
const cleanUp = (): void => {
  removeOldSignups({ database, storage, logger }).catch((error: unknown) =>
    logger.error({ err: error }, 'Old sign-ups were not deleted'),
  );
};
cleanUp();
setInterval(cleanUp, 3_600_000).unref();

summaries
  ?.resume()
  .catch((error: unknown) => logger.error({ err: error }, 'Old summaries were not continued'));

/** Lets running requests finish before the process ends. */
function shutDown(): void {
  server.close(() => {
    void database.$disconnect().finally(() => process.exit(0));
  });
}
process.once('SIGINT', shutDown);
process.once('SIGTERM', shutDown);
