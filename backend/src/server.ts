import { createApp } from './app.ts';
import { readEnv } from './config/env.ts';
import { createDatabase } from './lib/database.ts';
import { resendMailer } from './lib/email.ts';
import { createLogger } from './lib/logger.ts';
import { folderStorage, supabaseStorage } from './lib/storage.ts';
import { createAuth } from './modules/auth/auth.ts';

const env = readEnv();
const logger = createLogger();
const database = createDatabase(env);
const mailer =
  env.RESEND_API_KEY && env.EMAIL_FROM ? resendMailer(env.RESEND_API_KEY, env.EMAIL_FROM) : null;
const useSupabase = env.SUPABASE_URL && env.SUPABASE_SECRET_KEY;
const storage = useSupabase
  ? supabaseStorage(env.SUPABASE_URL!, env.SUPABASE_SECRET_KEY!)
  : folderStorage('.files');
if (!useSupabase) {
  logger.warn('Files are kept in backend/.files, because SUPABASE_SECRET_KEY is not set.');
}

const auth = createAuth({
  database,
  mailer,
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
  logger,
  frontendUrl: env.FRONTEND_URL,
  limitRequests: true,
});

const server = app.listen(env.PORT, (error) => {
  if (error) throw error;
  logger.info(`MediVault API is running on http://localhost:${env.PORT}`);
});

/** Lets running requests finish before the process ends. */
function shutDown(): void {
  server.close(() => {
    void database.$disconnect().finally(() => process.exit(0));
  });
}
process.once('SIGINT', shutDown);
process.once('SIGTERM', shutDown);
