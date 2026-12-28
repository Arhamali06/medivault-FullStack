import { randomUUID } from 'node:crypto';
import { hashPassword } from 'better-auth/crypto';
import { MOCK_ACCOUNTS } from '../../frontend/src/config/mockAuth.ts';
import { ADMIN_ID } from '../../frontend/src/config/roles.ts';
import { createSampleClinic } from '../../frontend/src/data/clinicSeed.ts';
import type { Appointment as ClinicAppointment } from '../../frontend/src/types/clinic.ts';
import { MEDICAL_HISTORY, VISIT_MINUTES } from '../../frontend/src/utils/careStatus.ts';
import { parseTime } from '../../frontend/src/utils/schedule.ts';
import * as Enums from '../src/generated/prisma/enums.ts';
import type { Prisma } from '../src/generated/prisma/client.ts';
import type { Database } from '../src/lib/database.ts';

/**
 * Copies the sample clinic of the front end into the database, so both show the same people. It becomes
 * a file of its own when the front end no longer needs its sample data.
 */

/** "Lab Results Review" -> LAB_RESULTS_REVIEW, or an error when the database does not know the value. */
function toEnum<T extends Record<string, string>>(values: T, text: string): T[keyof T] {
  const key = text.toUpperCase().replace(/[ -]/g, '_');
  if (!(key in values))
    throw new Error(`"${text}" is not one of ${Object.keys(values).join(', ')}`);
  return values[key] as T[keyof T];
}

/** A calendar day; columns of the type "date" have no time zone. */
const day = (key: string): Date => new Date(`${key.slice(0, 10)}T00:00:00Z`);
const dayOrNull = (key: string): Date | null => (key ? day(key) : null);
const momentOrNull = (iso: string): Date | null => (iso ? new Date(iso) : null);

/** Pakistan is five hours ahead of UTC all year. */
function visitTime({ date, time }: Pick<ClinicAppointment, 'date' | 'time'>) {
  const startsAt = new Date(
    new Date(`${date}T00:00:00+05:00`).getTime() + parseTime(time) * 60_000,
  );
  return { startsAt, endsAt: new Date(startsAt.getTime() + VISIT_MINUTES * 60_000) };
}

/** People without a sample sign-in get an address that can never receive email (example.com). */
const safeEmail = (email: string): string => email.replace(/@.*$/, '@example.com');

export async function addSampleData(database: Database, adminPassword: string): Promise<void> {
  const clinic = createSampleClinic();
  const signIns = new Map<string, (typeof MOCK_ACCOUNTS)[number]>(
    MOCK_ACCOUNTS.map((item) => [item.user.profileId, item]),
  );
  const accountOf = new Map(clinic.accounts.map((item) => [item.id, item]));

  const toUser = (
    person: { id: string; name: string; email: string; phone: string; address: string },
    role: Enums.Role,
    picture: string | undefined,
  ): Prisma.UserCreateManyInput => {
    const account = accountOf.get(person.id);
    const banned = account?.status === 'Suspended';
    return {
      id: person.id,
      name: person.name,
      email: signIns.get(person.id)?.email ?? safeEmail(person.email),
      emailVerified: true,
      image: picture ? `sample:${picture}` : null,
      role,
      banned,
      banReason: banned ? 'Suspended by an administrator' : null,
      phone: person.phone,
      address: person.address,
      lastLoginAt: momentOrNull(account?.lastLoginAt ?? ''),
      ...(account && { createdAt: new Date(account.registeredAt) }),
    };
  };
  const admin = signIns.get(ADMIN_ID)!;
  const users = [
    toUser(
      { ...admin.user, id: ADMIN_ID, name: admin.user.fullName, address: '' },
      'admin',
      undefined,
    ),
    ...clinic.patients.map((patient) => toUser(patient, 'patient', patient.photo)),
    ...clinic.doctors.map((doctor) =>
      toUser(doctor, 'doctor', doctor.avatar === 'none' ? undefined : doctor.avatar),
    ),
  ];
  const passwords = await Promise.all(
    [...signIns].map(async ([userId, item]) => ({
      userId,
      accountId: userId,
      providerId: 'credential',
      password: await hashPassword(userId === ADMIN_ID ? adminPassword : item.password),
    })),
  );
  // Shares get ids here, because the shared records have to point at them.
  const shares = clinic.shares.map((share) => ({ ...share, newId: randomUUID() }));

  // Everything or nothing: a lost connection never leaves half a clinic behind.
  await database.$transaction(
    async (tx) => {
      await tx.user.createMany({ data: users });
      await tx.account.createMany({ data: passwords });
      await tx.patient.createMany({
        data: clinic.patients.map((patient) => ({
          id: patient.id,
          number: Number(patient.pid.slice(3)),
          displayName: patient.displayName,
          gender: patient.gender,
          dateOfBirth: dayOrNull(patient.dateOfBirth),
          bloodGroup: patient.bloodGroup,
        })),
      });
      // The next person who signs up gets the number after the highest one.
      await tx.$executeRaw`SELECT setval(pg_get_serial_sequence('"Patient"', 'number'), (SELECT max("number") FROM "Patient"))`;
      await tx.doctor.createMany({
        data: clinic.doctors.map(({ schedule, ...doctor }) => ({
          id: doctor.id,
          displayName: doctor.displayName,
          specialty: doctor.specialty,
          qualifications: doctor.qualifications,
          experienceYears: doctor.experience,
          about: doctor.about,
          hospital: doctor.hospital,
          licenseNumber: doctor.licenseNumber,
          fee: doctor.fee,
          rating: doctor.rating,
          reviewCount: doctor.reviews,
          verification: toEnum(Enums.DoctorVerification, doctor.verification),
          unavailableOn: dayOrNull(schedule.unavailableOn),
          unavailableMessage: schedule.message,
          vacationEnabled: schedule.vacation.enabled,
          vacationFrom: dayOrNull(schedule.vacation.from),
          vacationTo: dayOrNull(schedule.vacation.to),
        })),
      });
      await tx.workingHours.createMany({
        data: clinic.doctors.flatMap((doctor) =>
          doctor.schedule.week.flatMap(({ enabled, slots }, weekday) =>
            slots.map(({ from, to }) => ({
              doctorId: doctor.id,
              weekday,
              fromMinute: from,
              toMinute: to,
              enabled,
            })),
          ),
        ),
      });
      await tx.savedDoctor.createMany({
        data: clinic.patients.flatMap((patient) =>
          patient.savedDoctorIds.map((doctorId) => ({ patientId: patient.id, doctorId })),
        ),
      });
      await tx.doctorApplication.createMany({
        data: clinic.applications.map(({ id, details, ...item }) => ({
          doctorId: id,
          stage: toEnum(Enums.ApplicationStage, item.stage),
          submittedAt: new Date(item.submittedAt),
          reviewedAt: momentOrNull(item.reviewedAt),
          correctedAt: momentOrNull(item.updatedAt),
          reason: item.reason,
          cnic: details.cnic,
          dateOfBirth: day(details.dateOfBirth),
          gender: details.gender,
          college: details.college,
          graduationYear: Number(details.graduationYear),
          licenseExpiry: day(details.licenseExpiry),
          requestedDocuments: item.requested.map((kind) => toEnum(Enums.DocumentKind, kind)),
          checks: item.checks.map((check) => toEnum(Enums.ReviewCheck, check)),
        })),
      });
      await tx.doctorDocument.createMany({
        data: clinic.applications.flatMap((item) =>
          item.documents.map(({ kind, fileName }) => ({
            applicationId: item.id,
            kind: toEnum(Enums.DocumentKind, kind),
            fileName,
            uploadedAt: new Date(item.submittedAt),
          })),
        ),
      });
      await tx.appointment.createMany({
        data: clinic.appointments.map((visit) => ({
          id: visit.id,
          patientId: visit.patientId,
          doctorId: visit.doctorId,
          ...visitTime(visit),
          type: toEnum(Enums.VisitType, visit.type),
          reason: visit.reason,
          fee: visit.fee,
          status: toEnum(Enums.AppointmentStatus, visit.status),
          createdAt: new Date(visit.createdAt),
          acceptedAt: momentOrNull(visit.acceptedAt),
          hiddenForPatient: visit.hiddenForPatient,
        })),
      });
      await tx.medicalRecord.createMany({
        data: clinic.records.map((record) => ({
          id: record.id,
          patientId: record.patientId,
          title: record.title,
          provider: record.provider,
          category: toEnum(Enums.RecordCategory, record.category),
          recordDate: day(record.recordDate),
          uploadedAt: new Date(record.uploadedAt),
          description: record.description,
          fileType: toEnum(Enums.FileType, record.fileType),
          fileName: record.fileName,
          sizeBytes: record.sizeBytes,
          status: toEnum(Enums.ProcessingStatus, record.status),
          summary: record.summary,
          findings: record.findings,
        })),
      });
      await tx.historyEntry.createMany({
        data: clinic.history.map((entry) => ({
          id: entry.id,
          patientId: entry.patientId,
          kind: toEnum(Enums.HistoryKind, entry.kind),
          title: entry.title,
          detail: entry.detail,
          verifiedById: entry.verifiedBy || null,
          updatedAt: new Date(entry.updatedAt),
        })),
      });
      await tx.careNote.createMany({
        data: clinic.careNotes.map((note) => ({
          ...note,
          status: toEnum(Enums.CareState, note.status),
        })),
      });
      await tx.recordShare.createMany({
        data: shares.map((share) => ({
          id: share.newId,
          patientId: share.patientId,
          doctorId: share.doctorId,
          permission: toEnum(Enums.SharePermission, share.permission),
          includesHistory: share.recordIds.includes(MEDICAL_HISTORY),
          expiresOn: day(share.expiresAt),
          createdAt: new Date(`${share.createdAt.slice(0, 10)}T09:00:00+05:00`),
          revokedAt: share.status === 'Revoked' ? new Date() : null,
        })),
      });
      await tx.sharedRecord.createMany({
        data: shares.flatMap((share) =>
          share.recordIds
            .filter((recordId) => recordId !== MEDICAL_HISTORY)
            .map((recordId) => ({ shareId: share.newId, recordId, patientId: share.patientId })),
        ),
      });
      await tx.notification.createMany({
        data: [
          ...clinic.notices.map((notice) => ({
            userId: notice.userId,
            topic: toEnum(Enums.NotificationTopic, notice.topic),
            text: notice.text,
            createdAt: new Date(notice.createdAt),
            readAt: notice.read ? new Date(notice.createdAt) : null,
          })),
          ...clinic.adminNotices.map((notice) => ({
            userId: ADMIN_ID,
            topic: toEnum(Enums.NotificationTopic, notice.topic),
            title: notice.title,
            text: notice.text,
            aboutUserId: notice.userId || null,
            createdAt: new Date(notice.createdAt),
            readAt: notice.read ? new Date(notice.createdAt) : null,
          })),
        ],
      });
      await tx.doctorActivity.createMany({
        data: clinic.activity.map((item) => ({
          doctorId: item.doctorId,
          kind: toEnum(Enums.ActivityKind, item.kind),
          title: item.title,
          detail: item.detail,
          at: new Date(item.at),
        })),
      });
      await tx.auditLog.createMany({
        data: clinic.audit.map((entry) => ({
          kind: toEnum(Enums.AuditKind, entry.kind),
          detail: entry.detail,
          at: new Date(entry.at),
          actorId: entry.actorId || null,
          subjectId: entry.userId || null,
        })),
      });
    },
    { timeout: 120_000 },
  );
}
