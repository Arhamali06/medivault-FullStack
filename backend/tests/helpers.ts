import { randomUUID } from 'node:crypto';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import pg from 'pg';
import { pino } from 'pino';
import request, { type Test } from 'supertest';
import { inject } from 'vitest';
import { addSampleData } from '../prisma/sampleData.ts';
import { createApp } from '../src/app.ts';
import type { AiService } from '../src/lib/aiService.ts';
import { createDatabase, type Database } from '../src/lib/database.ts';
import type { Mailer, Message } from '../src/lib/email.ts';
import { folderStorage } from '../src/lib/storage.ts';
import { createAuth } from '../src/modules/auth/auth.ts';
import { createSummaries } from '../src/modules/records/summaries.service.ts';

export const FRONTEND = 'http://localhost:5173';
export const ADMIN_PASSWORD = 'only-for-this-test-1';

/** A copy of the empty tables, so test files cannot disturb each other. */
export async function freshDatabase(): Promise<Database> {
  const url = new URL(inject('databaseUrl'));
  const name = `test_${randomUUID().replaceAll('-', '')}`;
  const template = url.pathname.slice(1);
  url.pathname = '/postgres';
  const client = new pg.Client({ connectionString: url.toString() });
  await client.connect();
  await client.query(`CREATE DATABASE ${name} TEMPLATE ${template}`);
  await client.end();
  url.pathname = `/${name}`;
  return createDatabase({ DATABASE_URL: url.toString() });
}

/** The whole API with the sample clinic, a storage folder of its own and a mailbox. */
export async function startClinic({
  limitRequests = false,
  ai = null,
}: { limitRequests?: boolean; ai?: AiService | null } = {}) {
  const database = await freshDatabase();
  await addSampleData(database, ADMIN_PASSWORD);
  const folder = mkdtempSync(join(tmpdir(), 'medivault-files-'));
  const storage = folderStorage(folder);
  const logger = pino({ level: 'silent' });
  const mailbox: Message[] = [];
  let isBroken = false;
  const mailer: Mailer = {
    async send(message) {
      if (isBroken) {
        isBroken = false;
        throw new Error('The email service is down.');
      }
      mailbox.push(message);
    },
  };
  const failNextEmail = () => {
    isBroken = true;
  };
  const summaries = ai && createSummaries({ database, storage, logger, ai, pauses: [10, 10] });
  const auth = createAuth({
    database,
    mailer,
    google: { clientId: 'test.apps.googleusercontent.com', clientSecret: 'only-in-tests' },
    logger,
    secret: 'a-secret-that-is-only-used-in-tests',
    apiUrl: 'http://localhost:4000',
    frontendUrl: FRONTEND,
    isProduction: false,
    limitRequests,
  });
  const app = createApp({
    auth,
    database,
    storage,
    mailer,
    ai,
    summaries,
    hasGoogle: true,
    logger,
    frontendUrl: FRONTEND,
    limitRequests,
  });
  return { app, summaries, database, storage, folder, mailbox, failNextEmail };
}
export type Clinic = Awaited<ReturnType<typeof startClinic>>;

/** The code in the last email to this address. */
export function codeFor({ mailbox }: Clinic, email: string): string {
  const mail = mailbox.findLast((item) => item.to === email && item.subject.includes('code'));
  const code = /^\d{6}$/m.exec(mail?.text ?? '')?.[0];
  if (!code) throw new Error(`No code was sent to ${email}.`);
  return code;
}

/** A browser: keeps the cookie and says which website it shows. */
export function visitor(app: Clinic['app']) {
  let cookie = '';
  const send = (test: Test): Test => {
    test.set('Origin', FRONTEND);
    if (cookie) test.set('Cookie', cookie);
    return test;
  };
  return {
    get: (path: string) => send(request(app).get(path)),
    post: (path: string, body: object = {}) => send(request(app).post(path)).send(body),
    put: (path: string, body: object = {}) => send(request(app).put(path)).send(body),
    patch: (path: string, body: object = {}) => send(request(app).patch(path)).send(body),
    delete: (path: string) => send(request(app).delete(path)),
    /** For forms with files. */
    form: (path: string) => send(request(app).post(path)),
    async signIn(email: string, password: string) {
      const response = await send(request(app).post('/api/auth/sign-in/email')).send({
        email,
        password,
      });
      const cookies = response.headers['set-cookie'] as unknown as string[] | undefined;
      if (cookies) cookie = cookies.map((item) => item.split(';')[0]).join('; ');
      return response;
    },
    get cookie() {
      return cookie;
    },
    useCookie(value: string) {
      cookie = value;
    },
  };
}
export type Visitor = ReturnType<typeof visitor>;

/** Everybody of the sample clinic who can sign in. */
export async function signInEverybody(app: Clinic['app']) {
  const enter = async (email: string, password: string) => {
    const person = visitor(app);
    const { status } = await person.signIn(email, password);
    if (status !== 200) throw new Error(`${email} could not sign in: ${status}`);
    return person;
  };
  const [arham, ayesha, ahmed, sana, admin] = await Promise.all([
    enter('patient@medivault.com', 'Patient@123'),
    enter('patient2@medivault.com', 'Patient@123'),
    enter('doctor@medivault.com', 'Doctor@123'),
    enter('doctor2@medivault.com', 'Doctor@123'),
    enter('admin@medivault.com', ADMIN_PASSWORD),
  ]);
  return { arham: arham!, ayesha: ayesha!, ahmed: ahmed!, sana: sana!, admin: admin! };
}

export const PDF = Buffer.from('%PDF-1.4\nA private test result\n%%EOF');
export const png = (text: string): Buffer =>
  Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.from(text)]);

/** A day in the future on which this weekday falls (0 = Monday), at least a week away. */
export function comingDay(weekday: number, weeks = 1): string {
  const now = new Date(Date.now() + 5 * 3_600_000);
  const today = (now.getUTCDay() + 6) % 7;
  const days = ((weekday - today + 7) % 7) + weeks * 7;
  return new Date(now.getTime() + days * 86_400_000).toISOString().slice(0, 10);
}
