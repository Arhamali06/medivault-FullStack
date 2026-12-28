import { createApp } from './app.ts';
import { readEnv } from './config/env.ts';
import { createDatabase } from './lib/database.ts';
import { createLogger } from './lib/logger.ts';

const env = readEnv();
const logger = createLogger();
const database = createDatabase(env);

const server = createApp({ database, frontendUrl: env.FRONTEND_URL, logger }).listen(
  env.PORT,
  (error) => {
    if (error) throw error;
    logger.info(`MediVault API is running on http://localhost:${env.PORT}`);
  },
);

/** Lets running requests finish before the process ends. */
function shutDown(): void {
  server.close(() => {
    void database.$disconnect().finally(() => process.exit(0));
  });
}
process.once('SIGINT', shutDown);
process.once('SIGTERM', shutDown);
