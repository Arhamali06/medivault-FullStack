import cors from 'cors';
import express, { type Express } from 'express';
import helmet from 'helmet';
import type { Logger } from 'pino';
import { pinoHttp } from 'pino-http';
import type { Database } from './lib/database.ts';
import { errorHandler, notFound } from './middleware/errors.ts';
import { healthRoutes } from './modules/health/health.routes.ts';

interface AppOptions {
  database: Database;
  frontendUrl: string;
  logger: Logger;
}

/** Builds the API without starting it, so tests can use it with their own database. */
export function createApp({ database, frontendUrl, logger }: AppOptions): Express {
  const app = express();
  app.use(pinoHttp({ logger }));
  app.use(helmet());
  app.use(cors({ origin: new URL(frontendUrl).origin, credentials: true }));
  // Answers can hold medical data, so no browser or proxy may keep a copy.
  app.use((_req, res, next) => {
    res.set('Cache-Control', 'no-store');
    next();
  });
  app.use(express.json({ limit: '100kb' }));

  app.use('/api/health', healthRoutes(database));

  app.use(notFound);
  app.use(errorHandler);
  return app;
}
