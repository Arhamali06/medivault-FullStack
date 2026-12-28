import { pino } from 'pino';
import request from 'supertest';
import { afterAll, describe, expect, inject, it } from 'vitest';
import { createApp } from '../src/app.ts';
import { createDatabase } from '../src/lib/database.ts';

const frontendUrl = 'http://localhost:5173';
const logger = pino({ level: 'silent' });
const database = createDatabase({ DATABASE_URL: inject('databaseUrl') });
const app = createApp({ database, frontendUrl, logger });

afterAll(() => database.$disconnect());

describe('API', () => {
  it('reports that the database works, and forbids keeping a copy of answers', async () => {
    const response = await request(app).get('/api/health').expect(200);
    expect(response.body).toEqual({ status: 'ok', database: 'up' });
    expect(response.headers['cache-control']).toBe('no-store');
    expect(response.headers['x-powered-by']).toBeUndefined();
  });

  it('reports a database that is down without giving details', async () => {
    const broken = createDatabase({ DATABASE_URL: 'postgresql://a:secret@127.0.0.1:1/none' });
    const response = await request(createApp({ database: broken, frontendUrl, logger }))
      .get('/api/health')
      .expect(503);
    expect(response.body).toEqual({ status: 'error', database: 'down' });
  });

  it('only lets the front end call it from a browser', async () => {
    const response = await request(app).get('/api/health').set('Origin', 'https://evil.example');
    expect(response.headers['access-control-allow-origin']).toBe(frontendUrl);
  });

  it('answers unknown addresses and broken JSON with a clear error', async () => {
    const missing = await request(app).get('/api/nothing').expect(404);
    expect(missing.body.error.code).toBe('NOT_FOUND');
    const broken = await request(app)
      .post('/api/nothing')
      .set('Content-Type', 'application/json')
      .send('{oops')
      .expect(400);
    expect(broken.body.error.code).toBe('BAD_REQUEST');
  });
});
