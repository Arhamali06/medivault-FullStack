import { pino, type Logger } from 'pino';
import request from 'supertest';
import { afterAll, describe, expect, inject, it } from 'vitest';
import { createApp } from '../src/app.ts';
import { createDatabase } from '../src/lib/database.ts';
import { folderStorage } from '../src/lib/storage.ts';
import { createAuth } from '../src/modules/auth/auth.ts';

const frontendUrl = 'http://localhost:5173';
const silent = pino({ level: 'silent' });
const appWith = (databaseUrl: string, limitRequests = false, logger: Logger = silent) => {
  const database = createDatabase({ DATABASE_URL: databaseUrl });
  const auth = createAuth({
    database,
    logger,
    frontendUrl,
    limitRequests,
    mailer: null,
    google: null,
    secret: 'a-secret-that-is-only-used-in-tests',
    apiUrl: 'http://localhost:4000',
    isProduction: false,
  });
  const storage = folderStorage('.unused');
  const app = createApp({
    auth,
    database,
    storage,
    mailer: null,
    ai: null,
    summaries: null,
    hasGoogle: false,
    frontendUrl,
    logger,
    limitRequests,
  });
  return { app, database };
};
const { app, database } = appWith(inject('databaseUrl'));

afterAll(() => database.$disconnect());

describe('API', () => {
  it('reports that the database works, and forbids keeping a copy of answers', async () => {
    const response = await request(app).get('/api/health').expect(200);
    expect(response.body).toEqual({ status: 'ok', database: 'up' });
    expect(response.headers['cache-control']).toBe('no-store');
    expect(response.headers['x-powered-by']).toBeUndefined();
  });

  it('reports a database that is down without giving details', async () => {
    const broken = appWith('postgresql://a:secret@127.0.0.1:1/none').app;
    const response = await request(broken).get('/api/health').expect(503);
    expect(response.body).toEqual({ status: 'error', database: 'down' });
  });

  it('only lets the front end call it from a browser', async () => {
    const response = await request(app).get('/api/health').set('Origin', 'https://evil.example');
    expect(response.headers['access-control-allow-origin']).toBe(frontendUrl);
  });

  it('refuses changes that come from another website', async () => {
    for (const origin of ['https://evil.example', undefined]) {
      const call = request(app).post('/api/register/patient');
      if (origin) call.set('Origin', origin);
      const response = await call.send({}).expect(403);
      expect(response.body.error.code).toBe('WRONG_ORIGIN');
    }
  });

  it('answers unknown addresses and broken JSON with a clear error', async () => {
    const missing = await request(app).get('/api/nothing').expect(404);
    expect(missing.body.error.code).toBe('NOT_FOUND');
    const broken = await request(app)
      .post('/api/nothing')
      .set('Origin', frontendUrl)
      .set('Content-Type', 'application/json')
      .send('{oops')
      .expect(400);
    expect(broken.body.error.code).toBe('BAD_REQUEST');
  });

  it('writes no secrets to the log', async () => {
    const lines: string[] = [];
    const logger = pino({ level: 'info' }, { write: (line: string) => void lines.push(line) });
    const logged = appWith(inject('databaseUrl'), false, logger);
    await request(logged.app)
      .get('/api/auth/reset-password/secret-of-the-link?callbackURL=x&other=secret-question')
      .set('Cookie', 'medivault.session_token=secret-cookie');
    expect(lines.join('')).toContain('/api/auth/reset-password/');
    expect(lines.join('')).not.toContain('secret-');
    await logged.database.$disconnect();
  });

  it('stops somebody who keeps trying', async () => {
    const limited = appWith(inject('databaseUrl'), true);
    const statuses: number[] = [];
    for (let attempt = 0; attempt < 11; attempt += 1) {
      const { status } = await request(limited.app)
        .post('/api/register/patient')
        .set('Origin', frontendUrl)
        .send({});
      statuses.push(status);
    }
    expect(statuses.slice(0, 10).every((status) => status === 400)).toBe(true);
    expect(statuses[10]).toBe(429);
    await limited.database.$disconnect();
  });
});
