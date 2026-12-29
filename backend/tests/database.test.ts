import { randomUUID } from 'node:crypto';
import { verifyPassword } from 'better-auth/crypto';
import { connect, createServer, type AddressInfo } from 'node:net';
import { afterAll, beforeAll, describe, expect, inject, it } from 'vitest';
import { addSampleData } from '../prisma/sampleData.ts';
import { createDatabase } from '../src/lib/database.ts';
import { freshDatabase } from './helpers.ts';

const database = await freshDatabase();
const ADMIN_PASSWORD = 'only-for-this-test';

beforeAll(() => addSampleData(database, ADMIN_PASSWORD));
afterAll(() => database.$disconnect());

const visit = (patientId: string, doctorId: string, start: string, minutes = 30) => ({
  patientId,
  doctorId,
  reason: 'Test',
  startsAt: new Date(start),
  endsAt: new Date(new Date(start).getTime() + minutes * 60_000),
});

describe('sample data', () => {
  it('has the same people and records as the front end', async () => {
    expect(await database.patient.count()).toBe(252);
    expect(await database.doctor.count()).toBe(13);
    expect(await database.medicalRecord.count()).toBe(347);
    expect(await database.user.count({ where: { banned: true } })).toBe(5);
  });

  it('keeps the time of a visit in Pakistan', async () => {
    const { startsAt } = await database.appointment.findUniqueOrThrow({ where: { id: 'apt-1' } });
    expect(startsAt.toISOString()).toMatch(/T06:30:00/); // 11:30 AM
  });

  it('stores passwords as a hash, and the chosen one for the administrator', async () => {
    const { password } = await database.account.findFirstOrThrow({ where: { userId: 'admin' } });
    expect(password).not.toContain(ADMIN_PASSWORD);
    expect(await verifyPassword({ hash: password!, password: ADMIN_PASSWORD })).toBe(true);
    expect(await verifyPassword({ hash: password!, password: 'Admin@123' })).toBe(false);
  });

  it('cannot send email to strangers', async () => {
    const others = await database.user.count({
      where: { accounts: { none: {} }, NOT: { email: { endsWith: '@example.com' } } },
    });
    expect(others).toBe(0);
  });

  it('gives the next patient a new number', async () => {
    const user = await database.user.create({
      data: { name: 'New', email: 'new@example.com', patient: { create: {} } },
      include: { patient: true },
    });
    expect(user.patient?.number).toBe(253);
  });
});

describe('connection', () => {
  it('is tried again when the first one gets stuck', async () => {
    const url = new URL(inject('databaseUrl'));
    const port = Number(url.port);
    let attempts = 0;
    const network = createServer((socket) => {
      attempts += 1;
      socket.on('error', () => undefined);
      if (attempts === 1) return; // never answers
      const target = connect(port, '127.0.0.1');
      target.on('error', () => socket.destroy());
      socket.pipe(target).pipe(socket);
    });
    await new Promise<void>((resolve) => network.listen(0, '127.0.0.1', resolve));
    url.port = String((network.address() as AddressInfo).port);
    const shaky = createDatabase({ DATABASE_URL: url.toString() });
    try {
      expect(await shaky.user.count()).toBe(0);
      expect(attempts).toBe(2);
    } finally {
      await shaky.$disconnect();
      network.close();
    }
  }, 20_000);
});

describe('rules of the database', () => {
  it('accepts only one of two bookings made at the same moment', async () => {
    const results = await Promise.allSettled(
      ['pat-124', 'pat-123'].map((id) =>
        database.appointment.create({ data: visit(id, 'doc-1', '2030-01-07T05:00:00Z') }),
      ),
    );
    expect(results.map(({ status }) => status).sort()).toEqual(['fulfilled', 'rejected']);
    const refused = results.find((item) => item.status === 'rejected');
    expect(String(refused?.reason)).toContain('Appointment_doctor_no_overlap');
  });

  it('refuses half-overlapping visits, but not the slot right after', async () => {
    await database.appointment.create({ data: visit('pat-122', 'doc-3', '2030-01-08T05:00:00Z') });
    await expect(
      database.appointment.create({ data: visit('pat-121', 'doc-3', '2030-01-08T05:15:00Z') }),
    ).rejects.toThrow('Appointment_doctor_no_overlap');
    await expect(
      database.appointment.create({ data: visit('pat-122', 'doc-4', '2030-01-08T05:00:00Z') }),
    ).rejects.toThrow('Appointment_patient_no_overlap');
    await database.appointment.create({ data: visit('pat-121', 'doc-3', '2030-01-08T05:30:00Z') });
  });

  it('frees the slot of a cancelled visit', async () => {
    const start = '2030-01-09T05:00:00Z';
    const { id } = await database.appointment.create({ data: visit('pat-122', 'doc-5', start) });
    await database.appointment.update({ where: { id }, data: { status: 'CANCELLED' } });
    await database.appointment.create({ data: visit('pat-121', 'doc-5', start) });
  });

  it("refuses to share another patient's record", async () => {
    const id = randomUUID();
    await database.recordShare.create({
      data: {
        id,
        patientId: 'pat-124',
        doctorId: 'doc-7',
        permission: 'VIEW_ONLY',
        expiresOn: new Date('2030-01-01'),
      },
    });
    // rec-1 belongs to pat-arham.
    for (const patientId of ['pat-124', 'pat-arham']) {
      await expect(
        database.sharedRecord.create({ data: { shareId: id, recordId: 'rec-1', patientId } }),
      ).rejects.toThrow();
    }
    await database.sharedRecord.create({
      data: { shareId: id, recordId: 'prec-1', patientId: 'pat-124' },
    });
  });

  it('refuses the same email or licence written differently', async () => {
    await expect(
      database.user.create({ data: { name: 'Copy', email: 'PATIENT@medivault.com' } }),
    ).rejects.toThrow();
    await expect(
      database.user.create({
        data: {
          name: 'Copy',
          email: 'copy@example.com',
          doctor: { create: { specialty: 'Cardiologist', licenseNumber: 'pmc 2016 10231' } },
        },
      }),
    ).rejects.toThrow();
  });

  it('hides every table from other database users', async () => {
    const open = await database.$queryRaw<{ tablename: string }[]>`
      SELECT tablename FROM pg_tables
      WHERE schemaname = 'public' AND NOT rowsecurity`;
    expect(open).toEqual([]);
  });
});
