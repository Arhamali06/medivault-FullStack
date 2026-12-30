import { toNodeHandler } from 'better-auth/node';
import cors from 'cors';
import express, { type Express } from 'express';
import { rateLimit } from 'express-rate-limit';
import helmet from 'helmet';
import type { Logger } from 'pino';
import { pinoHttp } from 'pino-http';
import type { AiService } from './lib/aiService.ts';
import type { Context } from './lib/context.ts';
import type { Database } from './lib/database.ts';
import type { Mailer } from './lib/email.ts';
import { HttpError } from './lib/httpError.ts';
import type { FileStorage } from './lib/storage.ts';
import { createAccess, sameOrigin } from './middleware/access.ts';
import { errorHandler, notFound } from './middleware/errors.ts';
import { accountRoutes, applicationRoutes } from './modules/admin/admin.routes.ts';
import {
  ownApplication,
  registration,
  signupCode,
} from './modules/applications/applications.routes.ts';
import {
  doctorAppointments,
  patientAppointments,
} from './modules/appointments/appointments.routes.ts';
import { doctorAssistant, patientAssistant } from './modules/assistant/assistant.routes.ts';
import type { Auth } from './modules/auth/auth.ts';
import { clinic, me } from './modules/clinic/clinic.routes.ts';
import { healthRoutes } from './modules/health/health.routes.ts';
import * as people from './modules/people/people.routes.ts';
import {
  clearPatientData,
  doctorRecords,
  patientRecords,
  recordSuggestions,
} from './modules/records/records.routes.ts';
import type { Summaries } from './modules/records/summaries.service.ts';
import {
  doctorRequests,
  patientRequests,
  patientShares,
} from './modules/sharing/sharing.routes.ts';

export interface AppOptions {
  auth: Auth;
  database: Database;
  storage: FileStorage;
  mailer: Mailer | null;
  ai: AiService | null;
  summaries: Summaries | null;
  /** Tells the website whether to show "Continue with Google". */
  hasGoogle: boolean;
  frontendUrl: string;
  logger: Logger;
  limitRequests: boolean;
}

/** Builds the API without starting it, so tests can use it with their own database. */
export function createApp(options: AppOptions): Express {
  const { auth, database, storage, mailer, ai, summaries, frontendUrl, logger, limitRequests } =
    options;
  const access = createAccess(auth, database);
  const context: Context = { database, storage, access, logger, mailer, ai, summaries };
  const limit = (minutes: number, max: number) =>
    rateLimit({
      windowMs: minutes * 60_000,
      limit: max,
      skip: () => !limitRequests,
      standardHeaders: 'draft-8',
      legacyHeaders: false,
      handler: () => {
        throw new HttpError(
          429,
          'TOO_MANY',
          'Too many attempts. Wait a few minutes and try again.',
        );
      },
    });

  const app = express();
  app.set('trust proxy', 1); // the proxy of the hosting service
  app.use(
    pinoHttp({
      logger,
      // Without headers, cookies, the question marks of an address and the secret of a reset link.
      serializers: {
        req: ({ id, method, url }: { id: unknown; method: string; url: string }) => ({
          id,
          method,
          url: url.split('?')[0]!.replace(/(\/reset-password\/).+/, '$1…'),
        }),
        res: ({ statusCode }: { statusCode: number }) => ({ statusCode }),
      },
    }),
  );
  app.use(helmet());
  app.use(cors({ origin: new URL(frontendUrl).origin, credentials: true }));
  // Answers can hold medical data, so no browser or proxy may keep a copy.
  app.use((_req, res, next) => {
    res.set('Cache-Control', 'no-store');
    next();
  });
  app.use('/api/health', healthRoutes(database));

  app.use(limit(1, 300));
  app.use(sameOrigin(frontendUrl));
  app.all('/api/auth/*splat', toNodeHandler(auth)); // reads the request itself, so before json()
  app.use(express.json({ limit: '300kb' }));

  app.get('/api/sign-in-options', (_req, res) => {
    res.json({ google: options.hasGoogle });
  });
  app.use('/api/register/code', limit(15, 40), signupCode(context));
  app.use('/api/register', limit(60, 10), registration(context));
  app.use('/api/me', access.signedIn, me());
  app.use('/api/application', access.signedIn, ownApplication(context));

  const everybody = access.allow('patient', 'doctor', 'admin');
  app.use('/api/clinic', everybody, clinic(context));
  app.use('/api/account', everybody, people.ownProfile(context));

  const patient = express.Router();
  patient.use('/appointments', patientAppointments(context));
  patient.use('/records/suggestions', limit(15, 60), recordSuggestions(context));
  patient.post('/records/:id/summary', limit(15, 30));
  patient.use('/records', patientRecords(context));
  patient.use('/assistant', limit(15, 40), patientAssistant(context));
  patient.use('/shares', patientShares(context));
  patient.use('/record-requests', patientRequests(context));
  patient.use('/history', people.patientHistory(context));
  patient.use('/saved-doctors', people.savedDoctors(context));
  patient.use('/data', clearPatientData(context));
  app.use('/api/patient', access.allow('patient'), patient);

  const doctor = express.Router();
  doctor.use('/appointments', doctorAppointments(context));
  doctor.use('/records', doctorRecords(context));
  doctor.use('/assistant', limit(15, 40), doctorAssistant(context));
  doctor.use('/record-requests', doctorRequests(context));
  doctor.use('/schedule', people.doctorSchedule(context));
  doctor.use('/care-notes', people.careNotes(context));
  app.use('/api/doctor', access.allow('doctor'), doctor);

  const admin = express.Router();
  admin.use('/accounts', accountRoutes(context));
  admin.use('/applications', applicationRoutes(context));
  app.use('/api/admin', access.allow('admin'), admin);

  app.use(notFound);
  app.use(errorHandler);
  return app;
}
