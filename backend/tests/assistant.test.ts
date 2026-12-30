import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { AiProblem, type AiService, type Question, type Reply } from '../src/lib/aiService.ts';
import { signInEverybody, startClinic, visitor, type Clinic } from './helpers.ts';

let asked: Question[] = [];
let answer: (question: Question) => Promise<Reply>;
const off = () => Promise.reject(new AiProblem('NOT_REACHED'));
const ai: AiService = {
  suggest: off,
  summarize: off,
  passages: off,
  ask: (question) => {
    asked.push(question);
    return answer(question);
  },
};

let clinic: Clinic;
let people: Awaited<ReturnType<typeof signInEverybody>>;
/** A patient who shares records with Dr. Ahmed. */
let shared: { id: string; patientId: string; recordIds: string[] };

beforeAll(async () => {
  clinic = await startClinic({ ai });
  people = await signInEverybody(clinic.app);
  const { body } = await people.ahmed.get('/api/clinic').expect(200);
  shared = body.clinic.shares.find((share: { patientId: string }) =>
    body.clinic.records.some(
      (record: { patientId: string; status: string }) =>
        record.patientId === share.patientId && record.status === 'Processed',
    ),
  );
});
afterAll(() => clinic.database.$disconnect());
beforeEach(() => {
  asked = [];
  answer = async ({ sources }) => ({
    parts: [
      { text: 'This is in your record.', sources: [sources[0]!.id] },
      { text: 'Hemoglobin carries oxygen.', sources: [] },
    ],
  });
});

const ask = (question: string, more: object = {}, person = people.arham) =>
  person.post('/api/patient/assistant', { question, ...more });
const askAsDoctor = (patientId: string, person = people.ahmed) =>
  person.post('/api/doctor/assistant', { question: 'Any allergies?', patientId });

describe('the assistant of a patient', () => {
  it('reads only the own records that have a summary', async () => {
    const id = 'pat-arham';
    const { body } = await ask('What do my reports mean?', { previous: ['Hello'] }).expect(200);
    const mine = await clinic.database.medicalRecord.findMany({ where: { patientId: id } });
    const ready = mine.filter(({ status }) => status === 'PROCESSED');
    const { sources, ...rest } = asked[0]!;
    const user = await clinic.database.user.findUniqueOrThrow({ where: { id } });
    expect(rest).toEqual({
      question: 'What do my reports mean?',
      previous: ['Hello'],
      audience: 'patient',
      private_words: [user.name, user.email, user.phone],
    });
    expect(new Set(sources.map((source) => source.id))).toEqual(
      new Set([...ready.map((record) => record.id), 'medical-history']),
    );
    expect(sources.at(-1)!.overview).toContain('Penicillin');
    expect(body.unread).toBe(mine.length - ready.length);
    expect(body.unread).toBeGreaterThan(0);
    expect(body.parts).toEqual([
      {
        text: 'This is in your record.',
        sources: [
          { recordId: sources[0]!.id, title: sources[0]!.title, date: sources[0]!.record_date },
        ],
      },
      { text: 'Hemoglobin carries oxygen.', sources: [] },
    ]);
  });

  it('sends the saved passages along', async () => {
    const record = await clinic.database.medicalRecord.findFirstOrThrow({
      where: { patientId: 'pat-arham', status: 'PROCESSED' },
    });
    const embedding = Buffer.from([0, 0, 128, 63]);
    await clinic.database.recordPassage.create({
      data: { recordId: record.id, position: 0, text: 'Glucose    98', embedding },
    });
    await ask('Is my sugar high?').expect(200);
    expect(asked[0]!.sources.find(({ id }) => id === record.id)!.passages).toEqual([
      { text: 'Glucose    98', embedding: 'AACAPw==' },
    ]);
  });

  it('does nothing when the patient switched it off', async () => {
    const settings = {
      appointmentReminders: true,
      accessActivity: true,
      assistantAccess: false,
      emergencyName: '',
      emergencyPhone: '',
    };
    const save = (assistantAccess: boolean, person = people.arham) =>
      person.put('/api/account/preferences', { ...settings, assistantAccess }).expect(200);
    await save(false);
    await ask('Anything?').expect(403);
    await save(true);
    // The same goes for a doctor who may see the records
    const before = await clinic.database.user.findUniqueOrThrow({
      where: { id: shared.patientId },
    });
    const set = (preferences: object) =>
      clinic.database.user.update({ where: { id: shared.patientId }, data: { preferences } });
    await set({ assistantAccess: false });
    await askAsDoctor(shared.patientId).expect(403);
    await set(before.preferences as object);
    expect(asked).toEqual([]);
  });

  it('explains why there is no answer', async () => {
    answer = async () => ({ parts: [] });
    expect((await ask('Who won the match?').expect(200)).body.parts).toEqual([]);
    for (const [code, words] of [
      ['LLM_BUSY', 'busy'],
      ['UNSURE', 'No reliable answer'],
      ['NOT_REACHED', 'Try again later'],
    ] as const) {
      answer = () => Promise.reject(new AiProblem(code));
      const { body } = await ask('Is it low?').expect(503);
      expect(body.error.message).toContain(words);
    }
    await ask('').expect(400);
    await ask('x'.repeat(501)).expect(400);
    await ask('Hello', {}, people.ahmed).expect(403);
    await ask('Hello', {}, visitor(clinic.app)).expect(401);
  });
});

describe('the assistant of a doctor', () => {
  it('reads only what this patient shares with this doctor', async () => {
    await askAsDoctor(shared.patientId).expect(200);
    const { body } = await people.ahmed.get('/api/clinic').expect(200);
    const visible = body.clinic.records
      .filter(
        (record: { patientId: string; status: string }) =>
          record.patientId === shared.patientId && record.status === 'Processed',
      )
      .map((record: { id: string }) => record.id);
    const sent = asked[0]!.sources.map(({ id }) => id).filter((id) => id !== 'medical-history');
    expect(asked[0]!.audience).toBe('doctor');
    expect(sent.length).toBeGreaterThan(0);
    expect(new Set(sent)).toEqual(new Set(visible));
    const log = await clinic.database.auditLog.findFirstOrThrow({ orderBy: { at: 'desc' } });
    expect(log).toMatchObject({ kind: 'RECORD_OPENED', subjectId: shared.patientId });
    expect(log.detail).toContain('asked the assistant');
    expect(log.detail).not.toContain('allergies');
  });

  it('gets the medical history only when it is shared too', async () => {
    const where = { patientId: shared.patientId, doctorId: 'doc-7' };
    await clinic.database.historyEntry.create({
      data: { patientId: shared.patientId, kind: 'ALLERGY', title: 'Peanuts' },
    });
    for (const includesHistory of [false, true]) {
      await clinic.database.recordShare.updateMany({ where, data: { includesHistory } });
      await askAsDoctor(shared.patientId).expect(200);
      expect(JSON.stringify(asked.at(-1)).includes('Peanuts')).toBe(includesHistory);
    }
  });

  it('refuses without permission, also when it ends during the question', async () => {
    await askAsDoctor(shared.patientId, people.sana).expect(403);
    await askAsDoctor('pat-arham').expect(403);
    await askAsDoctor('unknown').expect(403);
    expect(asked).toEqual([]);

    const good = answer;
    answer = async (question) => {
      await clinic.database.recordShare.updateMany({
        where: { patientId: shared.patientId, doctorId: 'doc-7' },
        data: { revokedAt: new Date() },
      });
      return good(question);
    };
    const { body } = await askAsDoctor(shared.patientId).expect(403);
    expect(JSON.stringify(body)).not.toContain('This is in your record');
  });
});
