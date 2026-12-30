import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { AiProblem, type AiService, type Summary } from '../src/lib/aiService.ts';
import { PDF, signInEverybody, startClinic, visitor, type Clinic } from './helpers.ts';

const RESULT: Summary = {
  summary: 'This is a blood test. Your hemoglobin is low.',
  findings: ['Hemoglobin: 12.5 g/dL, low (normal range 13.0 - 17.0)'],
  is_complete: true,
  passages: [{ text: 'Hemoglobin    12.5    13.0 - 17.0', embedding: 'AACAPw==' }],
};
let passageCalls = 0;
let answer: () => Promise<Summary>;
let calls: { file: Buffer; words: string[] }[] = [];
const ai: AiService = {
  suggest: () => Promise.reject(new AiProblem('NOT_REACHED')),
  summarize: (file, words) => {
    calls.push({ file, words });
    return answer();
  },
  passages: async () => {
    passageCalls += 1;
    return RESULT.passages;
  },
  ask: () => Promise.reject(new AiProblem('NOT_REACHED')),
};

let clinic: Clinic;
let people: Awaited<ReturnType<typeof signInEverybody>>;
beforeAll(async () => {
  clinic = await startClinic({ ai });
  people = await signInEverybody(clinic.app);
});
afterAll(async () => {
  await clinic.summaries!.idle();
  await clinic.database.$disconnect();
});
beforeEach(() => {
  calls = [];
  answer = async () => RESULT;
});

const upload = async (title: string, summarize = 'yes') => {
  await people.ayesha
    .form('/api/patient/records')
    .field('title', title)
    .field('category', 'Blood Tests')
    .field('recordDate', '2026-01-14')
    .field('summarize', summarize)
    .attach('file', PDF, 'scan.pdf')
    .expect(201);
  return (await clinic.database.medicalRecord.findFirstOrThrow({ where: { title } })).id;
};
const seen = async (id: string) => {
  const { body } = await people.ayesha.get('/api/clinic').expect(200);
  return body.clinic.records.find((record: { id: string }) => record.id === id);
};
const askFor = (id: string, person = people.ayesha) =>
  person.post(`/api/patient/records/${id}/summary`);

describe('summaries', () => {
  it('are written after the upload, and the label says how far it is', async () => {
    let finish = () => {};
    answer = () => new Promise((done) => (finish = () => done(RESULT)));
    const id = await upload('With summary');
    await expect.poll(() => calls.length).toBe(1);
    expect(await seen(id)).toMatchObject({ status: 'Processing', findings: [] });
    await askFor(id).expect(409); // not twice at the same time
    finish();
    await clinic.summaries!.idle();
    expect(await seen(id)).toMatchObject({
      status: 'Processed',
      ...{ summary: RESULT.summary, findings: RESULT.findings },
    });
    // The words to remove are those of the patient
    const user = await clinic.database.user.findUniqueOrThrow({
      where: { email: 'patient2@medivault.com' },
    });
    expect(calls).toEqual([{ file: PDF, words: [user.name, user.email, user.phone] }]);
    await askFor(id).expect(409); // it has one already
  });

  it('are only written when the patient wants one', async () => {
    const id = await upload('Without summary', 'no');
    await clinic.summaries!.idle();
    expect(calls).toEqual([]);
    expect(await seen(id)).toMatchObject({ status: 'Not Processed' });
    await askFor(id).expect(202);
    await clinic.summaries!.idle();
    expect(await seen(id)).toMatchObject({ status: 'Processed' });
  });

  it('belong to the owner of the record', async () => {
    const id = await upload('Private one', 'no');
    await askFor(id, people.arham).expect(404);
    await askFor(id, people.ahmed).expect(403);
    await askFor(id, visitor(clinic.app)).expect(401);
    await askFor('unknown').expect(404);
    await clinic.summaries!.idle();
    expect(calls).toEqual([]);
  });

  it('try again when the service is busy, but not when the file is the problem', async () => {
    const answers = [new AiProblem('LLM_BUSY'), new AiProblem('NOT_REACHED')];
    answer = async () => {
      const problem = answers.shift();
      if (problem) throw problem;
      return { ...RESULT, is_complete: false };
    };
    const id = await upload('Busy');
    await clinic.summaries!.idle();
    expect(calls).toHaveLength(3);
    expect((await seen(id)).summary).toContain('only its first part');

    calls = [];
    answer = async () => Promise.reject(new AiProblem('NO_TEXT'));
    const picture = await upload('X-ray');
    await clinic.summaries!.idle();
    expect(calls).toHaveLength(1);
    expect(await seen(picture)).toMatchObject({
      status: 'Failed',
      summary: expect.stringContaining('No text was found'),
    });
  });

  it('can fail without showing why, and be tried again', async () => {
    answer = async () => Promise.reject(new Error('secret detail'));
    const id = await upload('Failing');
    await clinic.summaries!.idle();
    expect(await seen(id)).toMatchObject({
      status: 'Failed',
      summary: 'The summary could not be written. Try again later.',
    });
    answer = async () => RESULT;
    await askFor(id).expect(202);
    await clinic.summaries!.idle();
    expect(await seen(id)).toMatchObject({ status: 'Processed', summary: RESULT.summary });
  });

  it('do not bring back a record that was deleted in the meantime', async () => {
    let finish = () => {};
    answer = () => new Promise((done) => (finish = () => done(RESULT)));
    const id = await upload('Deleted');
    await expect.poll(() => calls.length).toBe(1);
    await people.ayesha.delete(`/api/patient/records/${id}`).expect(200);
    finish();
    await clinic.summaries!.idle();
    expect(await clinic.database.medicalRecord.count({ where: { id } })).toBe(0);
  });

  it('go on after the server was stopped', async () => {
    const id = await upload('Interrupted', 'no');
    await clinic.database.medicalRecord.update({ where: { id }, data: { status: 'PROCESSING' } });
    await clinic.summaries!.resume();
    await clinic.summaries!.idle();
    expect(await seen(id)).toMatchObject({ status: 'Processed' });
  });

  it('leave passages for the assistant, also for a record that was summarized before', async () => {
    const id = await upload('With passages');
    await clinic.summaries!.idle();
    const passages = () => clinic.database.recordPassage.findMany({ where: { recordId: id } });
    expect(await passages()).toMatchObject([{ position: 0, text: RESULT.passages[0]!.text }]);

    await clinic.database.recordPassage.deleteMany({ where: { recordId: id } });
    for (const _ of [1, 2]) {
      await clinic.summaries!.resume();
      await clinic.summaries!.idle();
    }
    expect(passageCalls).toBe(1); // the second time there is nothing left to do
    expect(await passages()).toHaveLength(1);
    await people.ayesha.delete(`/api/patient/records/${id}`).expect(200);
    expect(await passages()).toHaveLength(0);
  });

  it('are switched off without the service', async () => {
    const other = await startClinic();
    const { ayesha } = await signInEverybody(other.app);
    expect((await ayesha.get('/api/clinic')).body.hasAi).toBe(false);
    const { id } = await other.database.medicalRecord.findFirstOrThrow({
      where: { patientId: 'pat-124' },
    });
    await ayesha.post(`/api/patient/records/${id}/summary`).expect(503);
    await other.database.$disconnect();
  });
});
