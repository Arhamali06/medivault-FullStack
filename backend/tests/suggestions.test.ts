import { createServer, type IncomingMessage, type Server, type ServerResponse } from 'node:http';
import type { AddressInfo } from 'node:net';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { readEnv } from '../src/config/env.ts';
import { aiServiceAt } from '../src/lib/aiService.ts';
import {
  PDF,
  signInEverybody,
  startClinic,
  visitor,
  type Clinic,
  type Visitor,
} from './helpers.ts';

/** The AI service is played by this test. */
const KEY = 'a-key-that-is-only-used-in-these-tests';
const FOUND = {
  title: 'Complete Blood Count (CBC)',
  category: 'BLOOD_TESTS',
  record_date: '2026-01-14',
  provider: 'City Care Laboratory',
};
let answer: (res: ServerResponse) => void;
let received: { key: unknown; path: string | undefined; body: Buffer }[] = [];
const reply = (status: number, body: unknown) => (res: ServerResponse) => {
  res.writeHead(status, { 'Content-Type': 'application/json' }).end(JSON.stringify(body));
};
const listen = async (req: IncomingMessage, res: ServerResponse) => {
  const parts: Buffer[] = [];
  for await (const part of req) parts.push(part as Buffer);
  received.push({ key: req.headers['x-service-key'], path: req.url, body: Buffer.concat(parts) });
  answer(res);
};

let service: Server;
let clinic: Clinic;
let people: Awaited<ReturnType<typeof signInEverybody>>;
beforeAll(async () => {
  service = createServer((req, res) => void listen(req, res));
  await new Promise<void>((done) => service.listen(0, '127.0.0.1', done));
  const { port } = service.address() as AddressInfo;
  clinic = await startClinic({
    ai: aiServiceAt(`http://127.0.0.1:${port}`, KEY, {
      suggest: 400,
      summarize: 400,
      passages: 400,
      ask: 400,
    }),
  });
  people = await signInEverybody(clinic.app);
});
afterAll(async () => {
  service.closeAllConnections();
  service.close();
  await clinic.database.$disconnect();
});
beforeEach(() => {
  received = [];
  answer = reply(200, FOUND);
});

const ask = (person: Visitor, content = PDF, name = 'scan.pdf') =>
  person.form('/api/patient/records/suggestions').attach('file', content, name);

describe('suggested details', () => {
  it('come from the AI service, and nothing is saved', async () => {
    const before = await clinic.database.medicalRecord.count();
    const { body } = await ask(people.arham).expect(200);
    expect(body).toEqual({
      title: 'Complete Blood Count (CBC)',
      category: 'Blood Tests',
      recordDate: '2026-01-14',
      provider: 'City Care Laboratory',
    });
    expect(received).toEqual([{ key: KEY, path: '/suggest', body: PDF }]);
    expect(await clinic.database.medicalRecord.count()).toBe(before);
  });

  it('are empty where the rules are not sure, and never a day in the future', async () => {
    answer = reply(200, { title: null, category: null, record_date: '2090-01-01', provider: null });
    const { body } = await ask(people.arham).expect(200);
    expect(body).toEqual({ title: '', category: '', recordDate: '', provider: '' });
  });

  it('are only for patients', async () => {
    await ask(visitor(clinic.app)).expect(401);
    await ask(people.ahmed).expect(403);
    await ask(people.admin).expect(403);
    expect(received).toEqual([]);
  });

  it('are not asked for a file that would be refused anyway', async () => {
    await ask(people.arham, Buffer.from('MZ program')).expect(400);
    await people.arham.form('/api/patient/records/suggestions').expect(400);
    expect(received).toEqual([]);
  });

  it('say what is wrong with a file, but not what is wrong with the service', async () => {
    answer = reply(422, { error: { code: 'PASSWORD', message: 'x' } });
    const locked = await ask(people.arham).expect(422);
    expect(locked.body.error.message).toContain('password');
    const problems = [
      reply(401, { error: { code: 'WRONG_KEY', message: 'secret detail' } }),
      reply(503, { error: { code: 'BUSY', message: 'secret detail' } }),
      reply(500, 'secret detail'),
      reply(200, { ...FOUND, category: 'secret detail' }),
      (res: ServerResponse) => res.writeHead(302, { Location: 'http://127.0.0.1:1/' }).end(),
      () => undefined, // never answers
    ];
    for (const problem of problems) {
      answer = problem;
      const { body } = await ask(people.arham).expect(503);
      expect(body.error).toEqual({
        code: 'AI_UNAVAILABLE',
        message: 'The document could not be read just now.',
      });
    }
  });

  it('are saved with the hospital or lab once the patient sends them', async () => {
    const send = (title: string) =>
      people.arham
        .form('/api/patient/records')
        .field('title', title)
        .field('category', 'Blood Tests')
        .field('recordDate', '2026-01-14')
        .attach('file', PDF, 'scan.pdf');
    await send('With lab').field('provider', 'City Care Laboratory').expect(201);
    await send('Without lab').field('provider', '').expect(201);
    const providerOf = async (title: string) =>
      (await clinic.database.medicalRecord.findFirstOrThrow({ where: { title } })).provider;
    expect(await providerOf('With lab')).toBe('City Care Laboratory');
    expect(await providerOf('Without lab')).toBe('Uploaded by you');
  });

  it('are switched off without the service', async () => {
    const other = await startClinic();
    const { arham } = await signInEverybody(other.app);
    const { body } = await ask(arham).expect(503);
    expect(body.error.code).toBe('AI_OFF');
    await other.database.$disconnect();
  });

  it('need both settings or none', () => {
    const env = {
      DATABASE_URL: 'postgresql://a:b@localhost:5432/x',
      BETTER_AUTH_SECRET: 'x'.repeat(32),
      AI_SERVICE_URL: 'http://127.0.0.1:8000',
    };
    expect(() => readEnv(env)).toThrow('AI_SERVICE_KEY');
    expect(readEnv({ ...env, AI_SERVICE_KEY: KEY }).AI_SERVICE_KEY).toBe(KEY);
  });
});
