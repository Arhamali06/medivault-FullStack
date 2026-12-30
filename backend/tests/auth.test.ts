import { readdir } from 'node:fs/promises';
import { pino } from 'pino';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import * as rules from '../src/lib/rules.ts';
import { removeOldSignups } from '../src/modules/applications/signup.service.ts';
import {
  codeFor,
  FRONTEND,
  PDF,
  png,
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

const newPatient = {
  fullName: 'Hina Malik',
  email: 'Hina@Example.com',
  phone: '+92 300 1112223',
  dateOfBirth: '1995-05-05',
  gender: 'Female',
  bloodGroup: 'A+',
  address: 'Gujrat',
  password: 'Hina-pass-1',
  acceptTerms: true,
};

const OMAR_CNIC = '34201-7654321-9';
const doctorForm = (person: Visitor, changes: Record<string, string> = {}, skip: string[] = []) => {
  const values: Record<string, string> = {
    fullName: 'Omar Sheikh',
    email: 'omar@example.com',
    phone: '+92 300 4445556',
    password: 'Omar-pass-1',
    acceptTerms: 'true',
    cnic: OMAR_CNIC,
    dateOfBirth: '1985-01-01',
    gender: 'Male',
    city: 'Lahore',
    licenseNumber: 'PMC-2015-99999',
    licenseExpiry: '2040-01-01',
    specialization: 'Cardiology',
    qualifications: 'MBBS',
    college: 'King Edward',
    graduationYear: '2010',
    experience: '12',
    hospital: '',
    ...changes,
  };
  const call = person.form('/api/register/doctor');
  for (const [key, value] of Object.entries(values)) call.field(key, value);
  for (const field of [
    'cnicFront',
    'cnicBack',
    'licenseFile',
    'degreeFile',
    'specializationFile',
  ]) {
    if (!skip.includes(field)) call.attach(field, png(field), `${field}.png`);
  }
  return call;
};

/** Types the code from the email, like somebody who just signed up. */
const confirm = (id: string, code: string) =>
  visitor(clinic.app).post('/api/register/code', { id, code });

describe('patients', () => {
  it('sign up, sign in and get their own empty dashboard', async () => {
    const person = visitor(clinic.app);
    const waiting = await person.post('/api/register/patient', newPatient).expect(202);
    expect(waiting.body).toEqual({ id: expect.any(String), email: 'hina@example.com' });
    // No account, and nothing for the administrator to see, before the code is typed.
    expect((await person.signIn('hina@example.com', newPatient.password)).status).toBe(401);
    expect(await clinic.database.user.count({ where: { email: 'hina@example.com' } })).toBe(0);
    await confirm(waiting.body.id, codeFor(clinic, 'hina@example.com')).expect(201);
    expect((await person.signIn('hina@example.com', newPatient.password)).status).toBe(200);
    const { body } = await person.get('/api/clinic').expect(200);
    expect(body.clinic.patients).toHaveLength(1);
    expect(body.clinic.patients[0]).toMatchObject({ name: 'Hina Malik', pid: 'MV-00253' });
    expect(body.clinic.records).toEqual([]);
  });

  it('cannot use an email twice, or choose their own role', async () => {
    const again = await visitor(clinic.app).post('/api/register/patient', newPatient).expect(409);
    expect(again.body.error.fields.email).toContain('already exists');
    const body = { ...newPatient, email: 'sneaky@example.com', role: 'admin', banned: false };
    const waiting = await visitor(clinic.app).post('/api/register/patient', body).expect(202);
    await confirm(waiting.body.id, codeFor(clinic, body.email)).expect(201);
    const saved = await clinic.database.user.findUnique({ where: { email: body.email } });
    expect(saved).toMatchObject({ role: 'patient', emailVerified: true });
  });

  it('never get a password back, and it is stored as a hash', async () => {
    const response = await people.arham.get('/api/clinic');
    expect(JSON.stringify(response.body)).not.toContain('password');
    const accounts = await clinic.database.account.findMany();
    expect(accounts.every(({ password }) => password && password.length > 100)).toBe(true);
  });

  it('need a Pakistani mobile number, which is always saved the same way', async () => {
    const spellings = ['03154912310', '+923154912310', '92 315-4912310', '0092 315 4912310'];
    expect(spellings.map((phone) => rules.phone.parse(phone))).toEqual(
      spellings.map(() => '+92 315 4912310'),
    );
    for (const phone of ['+92 315 491231', '+92 315 49123100', '+44 7911 123456', '053 3512345']) {
      const body = { ...newPatient, email: 'phone@example.com', phone };
      const refused = await visitor(clinic.app).post('/api/register/patient', body).expect(400);
      expect(refused.body.error.fields.phone).toContain('+92 315');
    }
  });

  it('are refused with weak or wrong passwords', async () => {
    const weak = { ...newPatient, email: 'weak@example.com', password: 'onlyletters' };
    await visitor(clinic.app).post('/api/register/patient', weak).expect(400);
    const wrong = await visitor(clinic.app).signIn('patient@medivault.com', 'Wrong-pass-1');
    const unknown = await visitor(clinic.app).signIn('nobody@example.com', 'Wrong-pass-1');
    expect([wrong.status, unknown.status]).toEqual([401, 401]);
    // The same answer for both, so nobody can find out who has an account.
    expect(wrong.body).toEqual(unknown.body);
  });
});

describe('codes sent by email', () => {
  const signUp = async (email: string) => {
    const { body } = await visitor(clinic.app)
      .post('/api/register/patient', { ...newPatient, email })
      .expect(202);
    return body.id as string;
  };
  const resend = (id: string) => visitor(clinic.app).post('/api/register/code/resend', { id });
  const change = (id: string, data: object) =>
    clinic.database.signup.update({ where: { id }, data });
  const wrongFor = (code: string) => (code === '000000' ? '111111' : '000000');

  it('are stored as a hash and never part of an answer', async () => {
    const id = await signUp('hash@example.com');
    const code = codeFor(clinic, 'hash@example.com');
    const saved = await clinic.database.signup.findUniqueOrThrow({ where: { id } });
    expect(saved.codeHash).not.toContain(code);
    const mail = clinic.mailbox.findLast(({ to }) => to === 'hash@example.com')!;
    expect(mail.html).toContain(`<strong>${code}</strong>`);
    expect(JSON.stringify(saved.details)).not.toContain(newPatient.password);
  });

  it('stop working after five wrong tries, also when all come at once', async () => {
    const id = await signUp('guess@example.com');
    const code = codeFor(clinic, 'guess@example.com');
    const first = await confirm(id, wrongFor(code)).expect(400);
    expect(first.body.error.fields.code).toContain('4 more times');
    await Promise.all([1, 2, 3, 4, 5, 6].map(() => confirm(id, wrongFor(code)).expect(400)));
    const { tries } = await clinic.database.signup.findUniqueOrThrow({ where: { id } });
    expect(tries).toBe(5);
    const right = await confirm(id, code).expect(400);
    expect(right.body.error.fields.code).toContain('Too many wrong codes');
    expect(await clinic.database.user.count({ where: { email: 'guess@example.com' } })).toBe(0);

    // A new code starts again, and the old one is worthless.
    expect((await resend(id).expect(429)).body.error.code).toBe('TOO_SOON');
    await change(id, { codeSentAt: new Date(0) });
    await resend(id).expect(200);
    const next = codeFor(clinic, 'guess@example.com');
    if (next !== code) await confirm(id, code).expect(400);
    await confirm(id, next).expect(201);
    await confirm(id, next).expect(404); // works once
  });

  it('expire, and are sent five times at most', async () => {
    const id = await signUp('late@example.com');
    await change(id, { codeExpiresAt: new Date(0) });
    const late = await confirm(id, codeFor(clinic, 'late@example.com')).expect(400);
    expect(late.body.error.fields.code).toContain('expired');
    await change(id, { codeSentAt: new Date(0), codesSent: 5 });
    expect((await resend(id).expect(429)).body.error.code).toBe('NO_MORE_CODES');
    await confirm('not-a-sign-up', '123456').expect(404);
    await confirm(id, 'abc').expect(400);
  });

  it('only finish the sign-up they were sent for', async () => {
    // Somebody else signs up with the same address and hopes that the owner types the code.
    const mine = await signUp('owner@example.com');
    const code = codeFor(clinic, 'owner@example.com');
    const theirs = await signUp('owner@example.com');
    if (codeFor(clinic, 'owner@example.com') !== code) await confirm(theirs, code).expect(400);
    await confirm(mine, code).expect(201);
    expect(await clinic.database.signup.count({ where: { id: theirs } })).toBe(0);
  });

  it('do not fill the inbox of one address', async () => {
    const id = await signUp('flood@example.com');
    await change(id, { codesSent: 8 });
    const body = { ...newPatient, email: 'flood@example.com' };
    await visitor(clinic.app).post('/api/register/patient', body).expect(429);
  });

  it('leave nothing behind when the email cannot be sent or is never confirmed', async () => {
    const files = async () =>
      (await readdir(clinic.folder, { recursive: true })).filter((name) => /\.\w+$/.test(name));
    const before = await files();
    clinic.failNextEmail();
    const failed = await doctorForm(visitor(clinic.app), { email: 'none@example.com' });
    expect(failed.status).toBe(502);
    expect(failed.body.error.fields.email).toContain('could not send');
    expect(await files()).toEqual(before);
    expect(await clinic.database.signup.count({ where: { email: 'none@example.com' } })).toBe(0);

    const { body } = await doctorForm(visitor(clinic.app), { email: 'never@example.com' });
    expect(await files()).toHaveLength(before.length + 5);
    await change(body.id, { createdAt: new Date(Date.now() - 25 * 3_600_000) });
    await removeOldSignups({ ...clinic, logger: pino({ level: 'silent' }) });
    expect(await files()).toEqual(before);
    await confirm(body.id, codeFor(clinic, 'never@example.com')).expect(404);
  });
});

describe('sessions', () => {
  it('use a cookie that scripts cannot read', async () => {
    const response = await visitor(clinic.app).signIn('patient@medivault.com', 'Patient@123');
    const cookie = String(response.headers['set-cookie']);
    expect(cookie).toMatch(/HttpOnly/i);
    expect(cookie).toMatch(/SameSite=Lax/i);
  });

  it('end on the server when somebody signs out', async () => {
    const person = visitor(clinic.app);
    await person.signIn('patient@medivault.com', 'Patient@123');
    const old = person.cookie;
    await person.post('/api/auth/sign-out').expect(200);
    person.useCookie(old);
    await person.get('/api/clinic').expect(401);
  });

  it('cannot be made up', async () => {
    const person = visitor(clinic.app);
    person.useCookie('medivault.session_token=pat-124.fake');
    await person.get('/api/clinic').expect(401);
    await visitor(clinic.app).get('/api/clinic').expect(401);
  });

  it('do not allow the built-in sign-up or profile routes', async () => {
    const body = { name: 'X', email: 'x@example.com', password: 'Xxxxxxxx1' };
    const signUp = await visitor(clinic.app).post('/api/auth/sign-up/email', body);
    expect(signUp.status).toBeGreaterThanOrEqual(400);
    const update = await people.arham.post('/api/auth/update-user', { name: 'X', role: 'admin' });
    expect(update.status).toBeGreaterThanOrEqual(400);
    const me = await people.arham.get('/api/me').expect(200);
    expect(me.body.user).toMatchObject({ role: 'patient', fullName: 'Arham Ali' });
  });
});

describe('passwords', () => {
  it('can be changed only with the current one, and follow the same rules', async () => {
    const person = visitor(clinic.app);
    await person.signIn('hina@example.com', newPatient.password);
    const change = (currentPassword: string, next: string) =>
      person.post('/api/auth/change-password', {
        currentPassword,
        newPassword: next,
        revokeOtherSessions: true,
      });
    expect((await change('Wrong-pass-1', 'Hina-pass-2')).status).toBe(400);
    expect((await change(newPatient.password, 'onlyletters')).status).toBe(400);
    expect((await change(newPatient.password, 'Hina-pass-2')).status).toBe(200);
    expect((await visitor(clinic.app).signIn('hina@example.com', 'Hina-pass-1')).status).toBe(401);
    expect((await visitor(clinic.app).signIn('hina@example.com', 'Hina-pass-2')).status).toBe(200);
  });

  it('is not enough for a page that belongs to somebody else', async () => {
    const hina = visitor(clinic.app);
    await hina.signIn('hina@example.com', 'Hina-pass-2');
    const { id } = (await hina.get('/api/me')).body.user;
    await hina.get('/api/clinic').set('X-User-Id', id).expect(200);
    const other = await hina.get('/api/clinic').set('X-User-Id', 'somebody-else').expect(401);
    expect(other.body.error.code).toBe('OTHER_USER');
  });

  it('can be reset by email, which ends every session and works once', async () => {
    const signedIn = visitor(clinic.app);
    await signedIn.signIn('hina@example.com', 'Hina-pass-2');
    const ask = (email: string) =>
      visitor(clinic.app).post('/api/auth/request-password-reset', {
        email,
        redirectTo: `${FRONTEND}/reset-password`,
      });
    const known = await ask('hina@example.com').expect(200);
    const unknown = await ask('nobody@example.com').expect(200);
    expect(known.body).toEqual(unknown.body);
    const mails = clinic.mailbox.filter(({ subject }) => subject.includes('password'));
    expect(mails.map(({ to }) => to)).toEqual(['hina@example.com']);
    const token = /reset-password\/([^?\s]+)/.exec(mails[0]!.text)![1];
    expect(mails[0]!.html).toContain(`/reset-password/${token}`);
    const reset = () =>
      visitor(clinic.app).post('/api/auth/reset-password', { token, newPassword: 'Hina-pass-3' });
    await reset().expect(200);
    expect((await reset()).status).toBe(400);
    await signedIn.get('/api/clinic').expect(401);
    expect((await visitor(clinic.app).signIn('hina@example.com', 'Hina-pass-3')).status).toBe(200);
  });
});

describe('doctors', () => {
  it('need every document, and real files', async () => {
    const missing = await doctorForm(visitor(clinic.app), {}, ['degreeFile']).expect(400);
    expect(missing.body.error.fields.degreeFile).toContain('required');
    const fake = await doctorForm(visitor(clinic.app), {}, ['degreeFile'])
      .attach('degreeFile', Buffer.from('<script>alert(1)</script>'), 'degree.pdf')
      .expect(400);
    expect(fake.body.error.fields.degreeFile).toContain('PDF, JPG or PNG');
    expect(
      await clinic.database.doctorDocument.count({ where: { storageKey: { not: null } } }),
    ).toBe(0);
  });

  it('wait for approval, correct documents when asked, and only then get in', async () => {
    const doctor = visitor(clinic.app);
    const waiting = await doctorForm(doctor).expect(202);
    // The administrator hears nothing before the address is confirmed.
    expect(await clinic.database.doctorApplication.count({ where: { cnic: OMAR_CNIC } })).toBe(0);
    await confirm(waiting.body.id, codeFor(clinic, 'omar@example.com')).expect(201);
    const { id } = (await clinic.database.user.findUnique({
      where: { email: 'omar@example.com' },
    }))!;

    // Signed in, but shut out of everything except their own application.
    expect((await doctor.signIn('omar@example.com', 'Omar-pass-1')).status).toBe(200);
    expect((await doctor.get('/api/me')).body).toMatchObject({
      user: { status: 'pending' },
      problem: { code: 'PENDING' },
    });
    await doctor.get('/api/clinic').expect(403);
    await doctor.post('/api/doctor/appointments/apt-1/accept').expect(403);
    const listed = (await people.arham.get('/api/clinic')).body.clinic.doctors;
    expect(listed.some((item: { id: string }) => item.id === id)).toBe(false);

    // The administrator reads a document; nobody else can.
    const { applications } = (await people.admin.get('/api/clinic')).body.clinic;
    const application = applications.find((item: { id: string }) => item.id === id);
    expect(application.documents).toHaveLength(5);
    const path = `/api/admin/applications/documents/${application.documents[0].fileId}/file`;
    expect((await people.admin.get(path).expect(200)).body).toEqual(png('cnicFront'));
    for (const person of [people.ahmed, people.arham, doctor]) await person.get(path).expect(403);

    // Approval needs the whole checklist.
    const admin = (action: string, body = {}) =>
      people.admin.post(`/api/admin/applications/${id}/${action}`, body);
    await admin('start').expect(200);
    expect((await admin('approve').expect(409)).body.error.message).toContain('checklist');
    await doctor.post(`/api/admin/applications/${id}/approve`).expect(403);

    // Sent back: the doctor replaces the licence, and the old file is deleted.
    await admin('request-changes', { documents: ['Medical license'], reason: 'Blurry' }).expect(
      200,
    );
    expect((await doctor.get('/api/application')).body.correction).toMatchObject({
      message: 'Blurry',
      documents: ['Medical license'],
    });
    const before = await clinic.database.doctorDocument.findFirstOrThrow({
      where: { applicationId: id, kind: 'MEDICAL_LICENSE' },
    });
    await doctor
      .form('/api/application/documents')
      .field('licenseNumber', 'PMC-2015-88888')
      .field('licenseExpiry', '2041-01-01')
      .field('cnic', '11111-1111111-1') // was not asked for, so it is ignored
      .attach('licenseFile', PDF, 'license.pdf')
      .expect(200);
    expect(await clinic.storage.read('doctor-documents', before.storageKey!)).toBeNull();
    const after = await clinic.database.doctorApplication.findUniqueOrThrow({
      where: { doctorId: id },
      include: { doctor: true },
    });
    expect(after).toMatchObject({ stage: 'UNDER_REVIEW', cnic: '34201-7654321-9' });
    expect(after.doctor.licenseNumber).toBe('PMC-2015-88888');

    for (const check of ['identity', 'license', 'degree', 'register']) {
      await admin('check', { check, on: true }).expect(200);
    }
    await admin('approve').expect(200);
    await doctor.get('/api/clinic').expect(200);
  });

  it('cannot register a CNIC or licence of somebody else, and leave no files behind', async () => {
    const files = async () => (await clinic.database.doctorDocument.findMany()).length;
    const before = await files();
    const cnic = await doctorForm(visitor(clinic.app), {
      email: 'two@example.com',
      licenseNumber: 'PMC-1111-11111',
    }).expect(409);
    expect(cnic.body.error.fields.cnic).toBeTruthy();
    const licence = await doctorForm(visitor(clinic.app), {
      email: 'two@example.com',
      cnic: '34201-7654322-9',
      licenseNumber: 'pmc 2016 10231',
    }).expect(409);
    expect(licence.body.error.fields.licenseNumber).toBeTruthy();
    expect(await files()).toBe(before);
    expect(await clinic.database.user.count({ where: { email: 'two@example.com' } })).toBe(0);
  });
});

describe('suspended accounts', () => {
  it('lose access at once, cannot sign in, and are reported', async () => {
    await people.sana.get('/api/clinic').expect(200);
    const change = (status: string) =>
      people.admin.post('/api/admin/accounts/status', { ids: ['doc-2', 'admin'], status });
    expect((await change('Suspended')).body.count).toBe(1); // never the administrator
    await people.sana.get('/api/clinic').expect(401);
    const refused = await visitor(clinic.app).signIn('doctor2@medivault.com', 'Doctor@123');
    expect(refused.status).toBe(403);
    expect(refused.body.message).toContain('suspended');
    expect(await clinic.database.auditLog.count({ where: { kind: 'SIGN_IN_BLOCKED' } })).toBe(1);
    await change('Active');
    expect((await visitor(clinic.app).signIn('doctor2@medivault.com', 'Doctor@123')).status).toBe(
      200,
    );
  });
});

describe('profiles', () => {
  it('change only what their owner may change', async () => {
    await people.ahmed
      .patch('/api/account/profile', {
        about: 'Heart specialist',
        verification: 'Rejected',
        rating: 1,
        role: 'admin',
        licenseNumber: 'FAKE-1',
      })
      .expect(200);
    const doctor = await clinic.database.doctor.findUniqueOrThrow({
      where: { id: 'doc-7' },
      include: { user: true },
    });
    expect(doctor).toMatchObject({
      about: 'Heart specialist',
      verification: 'VERIFIED',
      licenseNumber: 'MED-2025-12345',
      user: { role: 'doctor' },
    });
    await people.ahmed.patch('/api/account/profile', { email: 'new@example.com' }).expect(409);
    await people.ahmed
      .patch('/api/account/profile', { photo: 'https://evil.example/track.png' })
      .expect(400);
  });
});
