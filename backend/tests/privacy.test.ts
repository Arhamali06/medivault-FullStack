import { readdirSync } from 'node:fs';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  PDF,
  comingDay,
  signInEverybody,
  startClinic,
  visitor,
  type Clinic,
  type Visitor,
} from './helpers.ts';

let clinic: Clinic;
let people: Awaited<ReturnType<typeof signInEverybody>>;
beforeAll(async () => {
  clinic = await startClinic();
  people = await signInEverybody(clinic.app);
});
afterAll(() => clinic.database.$disconnect());

const dashboard = async (person: Visitor) =>
  (await person.get('/api/clinic').expect(200)).body.clinic;
const upload = (person: Visitor, title: string, content = PDF, name = 'Résult.pdf') =>
  person
    .form('/api/patient/records')
    .field('title', title)
    .field('category', 'Blood Tests')
    .field('recordDate', '2026-01-02')
    .attach('file', content, name);
const recordNamed = (title: string) =>
  clinic.database.medicalRecord.findFirstOrThrow({ where: { title } });
const NEXT_YEAR = '2090-01-01';

describe('what each person receives', () => {
  it('a patient: only their own data, and nothing about others in busy times', async () => {
    const data = await dashboard(people.ayesha);
    for (const key of ['records', 'history', 'shares', 'requests']) {
      expect(data[key].every((item: { patientId: string }) => item.patientId === 'pat-124')).toBe(
        true,
      );
    }
    expect(data.patients.map((item: { id: string }) => item.id)).toEqual(['pat-124']);
    expect(data.notices.every((item: { userId: string }) => item.userId === 'pat-124')).toBe(true);
    const taken = data.appointments.filter((item: { id: string }) => item.id.startsWith('taken-'));
    expect(taken.length).toBeGreaterThan(0);
    for (const item of taken) expect(item).toMatchObject({ patientId: '', reason: '', fee: null });
    expect(data.audit).toEqual([]);
    expect(data.applications).toEqual([]);
    expect(data.careNotes).toEqual([]);
    expect(
      data.doctors.every((item: { phone: string; email: string }) => !item.phone && !item.email),
    ).toBe(true);
  });

  it('a doctor: only shared records of their own patients', async () => {
    const data = await dashboard(people.sana);
    const ids = data.records.map((item: { id: string }) => item.id).sort();
    expect(ids).toEqual(['prec-1', 'prec-10', 'rec-1']);
    expect(data.history).toEqual([]); // nobody shared it
    expect(data.audit).toEqual([]);
    expect(data.applications).toEqual([]);
    // Someone who only asked for an appointment has no contact details yet.
    const asking = (await dashboard(people.ahmed)).patients.find(
      (item: { id: string }) => item.id === 'pat-248',
    );
    expect(asking).toMatchObject({ name: 'Ali Haider', phone: '', email: '', address: '' });
  });

  it('the administrator: no medical data at all', async () => {
    const data = await dashboard(people.admin);
    for (const key of ['records', 'shares', 'history', 'careNotes', 'requests']) {
      expect(data[key]).toEqual([]);
    }
    expect(data.appointments.length).toBeGreaterThan(300);
    expect(data.appointments.every((item: { reason: string }) => item.reason === '')).toBe(true);
    expect(data.patients.every((item: { bloodGroup: string }) => item.bloodGroup === '')).toBe(
      true,
    );
    const text = JSON.stringify(data);
    for (const secret of ['Penicillin', 'Chest discomfort', 'Lipid Profile', 'Hypertension']) {
      expect(text).not.toContain(secret);
    }
  });

  it('nobody can use the routes of another role', async () => {
    await people.ahmed.post('/api/patient/shares').expect(403);
    await people.admin.get('/api/patient/records/prec-1/file').expect(403);
    await people.admin.get('/api/doctor/records/prec-1/file').expect(403);
    await people.ayesha.post('/api/admin/accounts/status').expect(403);
    await people.ayesha.post('/api/doctor/appointments').expect(403);
  });
});

describe('files', () => {
  it('are checked, stored under a random name and only opened by their owner', async () => {
    await upload(people.ayesha, 'Private test').expect(201);
    const record = await recordNamed('Private test');
    expect(record).toMatchObject({ patientId: 'pat-124', fileName: 'Résult.pdf', fileType: 'PDF' });
    expect(record.storageKey).toMatch(/^pat-124\/[0-9a-f-]{36}\.pdf$/);
    const path = `/api/patient/records/${record.id}/file`;
    const file = await people.ayesha.get(path).expect(200);
    expect(file.body).toEqual(PDF);
    expect(file.headers['cache-control']).toBe('no-store');
    expect(file.headers['x-content-type-options']).toBe('nosniff');
    await people.arham.get(path).expect(404);
    await visitor(clinic.app).get(path).expect(401);
    await people.ahmed.get(`/api/doctor/records/${record.id}/file`).expect(403);
  });

  it('are refused when they are something else, empty or too large', async () => {
    await upload(people.ayesha, 'Bad', Buffer.from('MZ program'), 'virus.pdf').expect(400);
    await upload(people.ayesha, 'Bad', Buffer.alloc(0), 'empty.pdf').expect(400);
    const large = Buffer.concat([PDF, Buffer.alloc(10 * 1024 * 1024)]);
    const response = await upload(people.ayesha, 'Bad', large).expect(400);
    expect(response.body.error.message).toContain('too large');
    expect(await clinic.database.medicalRecord.count({ where: { title: 'Bad' } })).toBe(0);
  });

  it('cannot be changed or deleted by somebody else', async () => {
    const { id } = await recordNamed('Private test');
    const details = { title: 'Mine now', category: 'Other', recordDate: '2026-01-02' };
    await people.arham.patch(`/api/patient/records/${id}`, details).expect(404);
    await people.arham.delete(`/api/patient/records/${id}`).expect(404);
    await people.ayesha
      .patch(`/api/patient/records/${id}`, { ...details, title: 'Private test' })
      .expect(200);
  });
});

describe('sharing', () => {
  const share = (
    person: Visitor,
    recordIds: string[],
    permission = 'View Only',
    doctorId = 'doc-7',
  ) =>
    person.post('/api/patient/shares', { doctorId, recordIds, permission, expiresAt: NEXT_YEAR });

  it('gives exactly the chosen permission, and revoking works on the next request', async () => {
    const { id } = await recordNamed('Private test');
    const path = `/api/doctor/records/${id}/file`;
    await share(people.ayesha, [id]).expect(200);
    await people.ahmed.get(path).expect(200);
    expect((await people.ahmed.get(`${path}?download=1`).expect(403)).body.error.code).toBe(
      'VIEW_ONLY',
    );
    await people.sana.get(path).expect(403); // shared with another doctor only

    await share(people.ayesha, [id], 'View and Download').expect(200);
    await people.ahmed.get(`${path}?download=1`).expect(200);

    const active = await clinic.database.recordShare.findFirstOrThrow({
      where: { revokedAt: null, records: { some: { recordId: id } } },
    });
    await people.arham.post(`/api/patient/shares/${active.id}/revoke`).expect(404);
    await people.ayesha.post(`/api/patient/shares/${active.id}/revoke`).expect(200);
    await people.ahmed.get(path).expect(403);
    const data = await dashboard(people.ahmed);
    expect(data.records.some((item: { id: string }) => item.id === id)).toBe(false);
  });

  it('writes who opened a file in the audit log, without its title', async () => {
    const lines = await clinic.database.auditLog.findMany({ where: { kind: 'RECORD_OPENED' } });
    expect(lines.map(({ detail }) => detail).sort()).toEqual([
      'Dr. Ahmed Khan downloaded a medical record of Ayesha Khan.',
      'Dr. Ahmed Khan opened a medical record of Ayesha Khan.',
    ]);
  });

  it('ends by itself after the last day', async () => {
    const { id } = await recordNamed('Private test');
    await share(people.ayesha, [id]).expect(200);
    await people.ahmed.get(`/api/doctor/records/${id}/file`).expect(200);
    await clinic.database.recordShare.updateMany({
      where: { records: { some: { recordId: id } } },
      data: { expiresOn: new Date('2026-01-01') },
    });
    await people.ahmed.get(`/api/doctor/records/${id}/file`).expect(403);
  });

  it('is only possible with own records and own doctors', async () => {
    await share(people.ayesha, ['rec-1']).expect(409); // belongs to Arham
    await share(people.ayesha, ['prec-1'], 'View Only', 'doc-1').expect(409); // not her doctor
    const past = {
      doctorId: 'doc-7',
      recordIds: ['prec-1'],
      permission: 'View Only',
      expiresAt: '2026-01-01',
    };
    await people.ayesha.post('/api/patient/shares', past).expect(409);
  });

  it('shares the medical history separately, and one record can be taken back', async () => {
    await people.arham
      .post('/api/patient/shares', {
        doctorId: 'doc-2',
        recordIds: ['rec-1', 'rec-2', 'medical-history'],
        permission: 'View Only',
        expiresAt: NEXT_YEAR,
      })
      .expect(200);
    let data = await dashboard(people.sana);
    expect(data.history).toHaveLength(8);
    const { id } = data.shares.find(
      (item: { patientId: string }) => item.patientId === 'pat-arham',
    );
    // The older share with only rec-1 was replaced, so there is one permission per record.
    expect(
      data.shares.filter((item: { patientId: string }) => item.patientId === 'pat-arham'),
    ).toHaveLength(1);
    const revoke = (recordId: string) =>
      people.arham.post(`/api/patient/shares/${id}/revoke`, { recordId }).expect(200);
    await revoke('medical-history');
    data = await dashboard(people.sana);
    expect(data.history).toEqual([]);
    expect(data.records.some((item: { id: string }) => item.id === 'rec-2')).toBe(true);
    await revoke('rec-2');
    data = await dashboard(people.sana);
    expect(data.records.some((item: { id: string }) => item.id === 'rec-2')).toBe(false);
  });
});

describe('requests for records', () => {
  const ask = (person: Visitor, patientId: string) =>
    person.post('/api/doctor/record-requests', {
      patientId,
      categories: ['Blood Tests', 'Medical History'],
      detail: '',
      reason: 'Before the visit',
      appointmentId: '',
    });

  it('give no access, can be declined, and are answered by sharing', async () => {
    await ask(people.sana, 'pat-122').expect(409); // not her patient
    const before = (await dashboard(people.sana)).records.length;
    await ask(people.sana, 'pat-arham').expect(201);
    await ask(people.sana, 'pat-arham').expect(409); // one at a time
    expect((await dashboard(people.sana)).records).toHaveLength(before);
    const open = () =>
      clinic.database.recordRequest.findFirstOrThrow({ where: { status: 'PENDING' } });
    const first = await open();
    await people.ayesha
      .post(`/api/patient/record-requests/${first.id}/decline`, { message: '' })
      .expect(409);
    await people.arham
      .post(`/api/patient/record-requests/${first.id}/decline`, { message: 'No' })
      .expect(200);

    await ask(people.sana, 'pat-arham').expect(201);
    const second = await open();
    const answer = {
      doctorId: 'doc-2',
      recordIds: ['rec-5'],
      permission: 'View Only',
      expiresAt: NEXT_YEAR,
      requestId: second.id,
    };
    await people.arham.post('/api/patient/shares', answer).expect(200);
    await people.arham.post('/api/patient/shares', answer).expect(409); // already answered
  });
});

describe('appointments', () => {
  const day = comingDay(0); // a Monday
  const request = (person: Visitor, time: string, doctorId = 'doc-3', date = day) =>
    person.post('/api/patient/appointments', { doctorId, date, time, reason: 'Checkup' });

  it('cannot take the same time twice, even at the same moment', async () => {
    const results = await Promise.all([
      request(people.arham, '09:00 AM'),
      request(people.ayesha, '09:00 AM'),
    ]);
    // Never 500: without a lock on the doctor the database sometimes stopped one as a deadlock.
    expect(results.map(({ status }) => status).sort()).toEqual([201, 409]);
  });

  it('follow the working hours and the other rules', async () => {
    await request(people.arham, '09:10 AM', 'doc-4').expect(409); // not a slot
    await request(people.arham, '08:00 PM', 'doc-4').expect(409); // closed
    await request(people.arham, '10:00 AM', 'doc-4', comingDay(6)).expect(409); // Sunday
    await request(people.arham, '10:00 AM', 'doc-4', '2026-01-05').expect(409); // past
    await request(people.arham, '10:00 AM', 'doc-8').expect(409); // not verified
    await request(people.arham, '10:00 AM', 'doc-13').expect(409); // suspended
    await request(people.arham, '25:00 AM', 'doc-4').expect(400);
  });

  it('are only changed by the right doctor, and accepting makes a patient', async () => {
    await request(people.ayesha, '03:00 PM', 'doc-7').expect(201);
    const visit = await clinic.database.appointment.findFirstOrThrow({
      where: { patientId: 'pat-124', doctorId: 'doc-7', reason: 'Checkup' },
    });
    await people.sana.post(`/api/doctor/appointments/${visit.id}/accept`).expect(404);
    await people.ahmed.post(`/api/doctor/appointments/${visit.id}/accept`).expect(200);
    await people.ahmed.post(`/api/doctor/appointments/${visit.id}/accept`).expect(409);
    await people.ahmed
      .post(`/api/doctor/appointments/${visit.id}/status`, { status: 'Completed' })
      .expect(409);
    const move = { date: comingDay(0, 2), time: '04:00 PM' };
    await people.ahmed.post(`/api/doctor/appointments/${visit.id}/reschedule`, move).expect(200);
    const data = await dashboard(people.ayesha);
    expect(data.appointments.find((item: { id: string }) => item.id === visit.id)).toMatchObject({
      ...move,
      status: 'Confirmed',
    });
    await people.arham.post(`/api/patient/appointments/${visit.id}/cancel`).expect(404);
    await people.ayesha.post(`/api/patient/appointments/${visit.id}/cancel`).expect(200);
  });

  it('show the fee the doctor chose, and keep it when the doctor changes it later', async () => {
    const setFee = (person: Visitor, fee: unknown) => person.patch('/api/account/profile', { fee });
    const shownFee = async () =>
      (await dashboard(people.ayesha)).doctors.find((item: { id: string }) => item.id === 'doc-7')
        .fee;
    await setFee(people.ahmed, 2750).expect(200);
    expect(await shownFee()).toBe(2750);

    await request(people.ayesha, '05:00 PM', 'doc-7', comingDay(0, 3)).expect(201);
    await setFee(people.ahmed, 9000).expect(200);
    const visit = await clinic.database.appointment.findFirstOrThrow({
      where: { patientId: 'pat-124', doctorId: 'doc-7', status: 'REQUESTED', reason: 'Checkup' },
    });
    expect(visit.fee).toBe(2750);

    for (const wrong of [0, -5, 10.5, 100_001, '2000']) {
      await setFee(people.ahmed, wrong).expect(400);
    }
    expect(await shownFee()).toBe(9000);
    await people.ahmed.patch('/api/account/profile', { about: 'Same fee' }).expect(200);
    expect(await shownFee()).toBe(9000); // not sent, so not changed
    await setFee(people.ahmed, null).expect(200);
    expect(await shownFee()).toBeNull();
  });

  it('can be booked by a doctor for their own patients only', async () => {
    const booking = { date: comingDay(1), time: '09:00 AM', type: 'Follow-up', reason: 'Review' };
    await people.ahmed
      .post('/api/doctor/appointments', { ...booking, patientId: 'pat-arham' })
      .expect(409);
    await people.ahmed
      .post('/api/doctor/appointments', { ...booking, patientId: 'pat-122' })
      .expect(201);
  });
});

describe('own data', () => {
  it('history: a change removes the mark of a doctor, and others cannot touch it', async () => {
    const entry = { kind: 'allergy', title: 'Penicillin', detail: 'Changed' };
    await people.ayesha.put('/api/patient/history/al-1', entry).expect(404);
    await people.arham.put('/api/patient/history/al-1', entry).expect(200);
    const saved = await clinic.database.historyEntry.findUniqueOrThrow({ where: { id: 'al-1' } });
    expect(saved).toMatchObject({ detail: 'Changed', verifiedById: null, patientId: 'pat-arham' });
    await people.arham.post('/api/patient/history', { ...entry, title: 'peanuts' }).expect(409);
  });

  it('schedule, notes, settings and notifications are saved', async () => {
    const { schedule } = (await dashboard(people.ahmed)).doctors[0];
    schedule.week[6] = { day: 'Sunday', enabled: true, slots: [{ from: 600, to: 720 }] };
    await people.ahmed.put('/api/doctor/schedule', schedule).expect(200);
    expect((await dashboard(people.ahmed)).doctors[0].schedule).toEqual(schedule);
    schedule.week[0].slots = [
      { from: 600, to: 720 },
      { from: 660, to: 780 },
    ];
    await people.ahmed.put('/api/doctor/schedule', schedule).expect(400);

    await people.ahmed.put('/api/doctor/care-notes/pat-124', { status: 'Inactive' }).expect(200);
    await people.ahmed.put('/api/doctor/care-notes/pat-arham', { status: 'Inactive' }).expect(409);

    const preferences = {
      appointmentReminders: false,
      accessActivity: true,
      assistantAccess: true,
      emergencyName: 'Ali',
      emergencyPhone: '+92 300 1234567',
    };
    await people.arham.put('/api/account/preferences', preferences).expect(200);
    expect((await people.arham.get('/api/clinic')).body.preferences).toEqual(preferences);
    const wrong = { ...preferences, emergencyPhone: '12345' };
    await people.arham.put('/api/account/preferences', wrong).expect(400);
    // A number from before this rule does not block the switches.
    await clinic.database.patient.updateMany({ data: { emergencyPhone: '12345' } });
    await people.arham.put('/api/account/preferences', wrong).expect(200);

    await people.ahmed.post('/api/account/notifications', { read: true }).expect(200);
    expect(
      (await dashboard(people.ahmed)).notices.every((item: { read: boolean }) => item.read),
    ).toBe(true);
    expect(
      (await dashboard(people.sana)).notices.some((item: { read: boolean }) => !item.read),
    ).toBe(true);
  });

  it('"clear all data" deletes records and files, and leaves other people alone', async () => {
    await upload(people.arham, 'To delete').expect(201);
    const { storageKey } = await recordNamed('To delete');
    const others = await clinic.database.medicalRecord.count({
      where: { patientId: { not: 'pat-arham' } },
    });
    await people.arham.delete('/api/patient/data').expect(200);
    const data = await dashboard(people.arham);
    expect([data.records, data.shares, data.requests]).toEqual([[], [], []]);
    expect(await clinic.storage.read('medical-records', storageKey!)).toBeNull();
    expect(readdirSync(`${clinic.folder}/medical-records/pat-124`).length).toBe(1);
    expect(
      await clinic.database.medicalRecord.count({ where: { patientId: { not: 'pat-arham' } } }),
    ).toBe(others);
    // The doctor keeps the visits, but no longer sees the records.
    expect(
      (await dashboard(people.sana)).records.some(
        (item: { patientId: string }) => item.patientId === 'pat-arham',
      ),
    ).toBe(false);
  });
});
