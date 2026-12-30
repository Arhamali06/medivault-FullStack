import type { Doctor, Prisma, User, WorkingHours } from '../../generated/prisma/client.ts';
import type { Database } from '../../lib/database.ts';
import * as label from '../../lib/labels.ts';
import { dateKeyOf, dayKey, timeOf } from '../../lib/time.ts';
import type { CurrentUser } from '../../middleware/access.ts';
import { availabilityOf } from '../appointments/schedule.ts';
import { usableBy } from '../sharing/access.service.ts';

/**
 * What each person may see, in the form the front end works with. Everything is chosen by the id of
 * the signed-in person. Whatever is not in these functions never leaves the server.
 */

const MAX_NOTICES = 60;
const MAX_ACTIVITY = 60;
const MAX_AUDIT = 2000;

const iso = (moment: Date | null | undefined): string => moment?.toISOString() ?? '';
const SAMPLE = 'sample:';
const uploadedPhoto = (image: string | null): string =>
  image && !image.startsWith(SAMPLE) ? image : '';
const samplePhoto = (image: string | null): string | undefined =>
  image?.startsWith(SAMPLE) ? image.slice(SAMPLE.length) : undefined;

/** Nothing of anybody. Each role fills in only its own part. */
const nothing = () => ({
  doctors: [] as unknown[],
  patients: [] as unknown[],
  appointments: [] as unknown[],
  records: [] as unknown[],
  shares: [] as unknown[],
  requests: [] as unknown[],
  history: [] as unknown[],
  careNotes: [] as unknown[],
  notices: [] as unknown[],
  activity: [] as unknown[],
  accounts: [] as unknown[],
  applications: [] as unknown[],
  audit: [] as unknown[],
  adminNotices: [] as unknown[],
});

type DoctorRow = Doctor & { user: User; workingHours: WorkingHours[] };
const withDoctor = { user: true, workingHours: true } as const;

const doctorView = (doctor: DoctorRow, showContact: boolean) => ({
  id: doctor.id,
  name: doctor.user.name,
  displayName: doctor.displayName || doctor.user.name,
  specialty: doctor.specialty,
  qualifications: doctor.qualifications,
  experience: doctor.experienceYears,
  about: doctor.about,
  hospital: doctor.hospital,
  licenseNumber: doctor.licenseNumber,
  phone: showContact ? doctor.user.phone : '',
  email: showContact ? doctor.user.email : '',
  address: doctor.user.address,
  photo: uploadedPhoto(doctor.user.image),
  fee: doctor.fee,
  rating: Number(doctor.rating),
  reviews: doctor.reviewCount,
  avatar: samplePhoto(doctor.user.image) ?? 'none',
  verification: label.VERIFICATION[doctor.verification],
  schedule: availabilityOf(doctor),
});

type PatientRow = Prisma.PatientGetPayload<{ include: { user: true } }>;

/** `contact` and `medical` are off for people who only need to know who it is. */
const patientView = (patient: PatientRow, show: { contact: boolean; medical: boolean }) => {
  const photo = samplePhoto(patient.user.image);
  return {
    id: patient.id,
    pid: `MV-${String(patient.number).padStart(5, '0')}`,
    name: patient.user.name,
    displayName: patient.displayName,
    gender: patient.gender,
    dateOfBirth: dayKey(patient.dateOfBirth),
    bloodGroup: show.medical ? patient.bloodGroup : '',
    phone: show.contact ? patient.user.phone : '',
    email: show.contact ? patient.user.email : '',
    address: show.contact ? patient.user.address : '',
    savedDoctorIds: [] as string[],
    ...(photo && { photo }),
  };
};

type VisitRow = Prisma.AppointmentGetPayload<object>;
const visitView = (visit: VisitRow) => ({
  id: visit.id,
  patientId: visit.patientId,
  doctorId: visit.doctorId,
  date: dateKeyOf(visit.startsAt),
  time: timeOf(visit.startsAt),
  type: label.VISIT_TYPE[visit.type],
  reason: visit.reason,
  fee: visit.fee,
  status: label.VISIT_STATUS[visit.status],
  createdAt: iso(visit.createdAt),
  acceptedAt: iso(visit.acceptedAt),
  hiddenForPatient: visit.hiddenForPatient,
});

type RecordRow = Prisma.MedicalRecordGetPayload<object>;
const recordView = (record: RecordRow) => ({
  id: record.id,
  patientId: record.patientId,
  title: record.title,
  provider: record.provider,
  category: label.CATEGORY[record.category],
  recordDate: dayKey(record.recordDate),
  uploadedAt: iso(record.uploadedAt),
  description: record.description,
  fileType: record.fileType,
  fileName: record.fileName,
  sizeBytes: record.sizeBytes,
  status: label.RECORD_STATUS[record.status],
  summary:
    record.status === 'PROCESSING'
      ? 'The summary of this document is being written. This can take a minute.'
      : record.summary ||
        'The file is stored privately. A summary of this document is not available yet.',
  findings: record.findings,
  uploaded: record.storageKey !== null,
});

type ShareRow = Prisma.RecordShareGetPayload<{
  include: { records: { select: { recordId: true } } };
}>;
const shareView = (share: ShareRow) => ({
  id: share.id,
  patientId: share.patientId,
  doctorId: share.doctorId,
  recordIds: [
    ...share.records.map(({ recordId }) => recordId),
    ...(share.includesHistory ? [label.MEDICAL_HISTORY] : []),
  ],
  permission: label.PERMISSION[share.permission],
  expiresAt: dayKey(share.expiresOn),
  createdAt: dateKeyOf(share.createdAt),
  status: share.revokedAt ? 'Revoked' : 'Active',
});

const requestView = (request: Prisma.RecordRequestGetPayload<object>) => ({
  id: request.id,
  patientId: request.patientId,
  doctorId: request.doctorId,
  categories: [
    ...request.categories.map((category) => label.CATEGORY[category]),
    ...(request.includesHistory ? [label.HISTORY_CATEGORY] : []),
  ],
  detail: request.detail,
  reason: request.reason,
  appointmentId: request.appointmentId ?? '',
  status: label.REQUEST_STATUS[request.status],
  reply: request.reply,
  createdAt: iso(request.createdAt),
});

const historyView = (entry: Prisma.HistoryEntryGetPayload<object>) => ({
  id: entry.id,
  patientId: entry.patientId,
  kind: label.HISTORY_KIND[entry.kind],
  title: entry.title,
  detail: entry.detail,
  verifiedBy: entry.verifiedById ?? '',
  updatedAt: iso(entry.updatedAt),
});

const noticesOf = (database: Database, userId: string) =>
  database.notification.findMany({
    where: { userId },
    orderBy: [{ createdAt: 'desc' }, { id: 'asc' }],
    take: MAX_NOTICES,
  });
type NoticeRow = Awaited<ReturnType<typeof noticesOf>>[number];
const noticeView = (notice: NoticeRow) => ({
  id: notice.id,
  userId: notice.userId,
  topic: label.slug(notice.topic),
  text: notice.text,
  createdAt: iso(notice.createdAt),
  read: notice.readAt !== null,
  ...(notice.requestId && { requestId: notice.requestId }),
});

const newest = {
  orderBy: [{ createdAt: 'desc' as const }, { id: 'asc' as const }],
};

async function forPatient(database: Database, patientId: string) {
  const mine = { where: { patientId } };
  const [patient, appointments, records, shares, requests, history, saved, notices] =
    await Promise.all([
      database.patient.findUniqueOrThrow({ where: { id: patientId }, include: { user: true } }),
      database.appointment.findMany({ ...mine, ...newest }),
      database.medicalRecord.findMany({ ...mine, orderBy: { uploadedAt: 'desc' } }),
      database.recordShare.findMany({
        ...mine,
        ...newest,
        include: { records: { select: { recordId: true } } },
      }),
      database.recordRequest.findMany({ ...mine, ...newest }),
      database.historyEntry.findMany({ ...mine, orderBy: { id: 'asc' } }),
      database.savedDoctor.findMany(mine),
      noticesOf(database, patientId),
    ]);
  const known = new Set(
    [
      ...[...appointments, ...shares, ...requests, ...saved].map((item) => item.doctorId),
      ...history.map((entry) => entry.verifiedById),
    ].filter((id): id is string => id !== null),
  );
  // Doctors who can be booked, and those this patient already has something to do with.
  const doctors = await database.doctor.findMany({
    where: {
      OR: [{ verification: 'VERIFIED', user: { banned: false } }, { id: { in: [...known] } }],
    },
    include: withDoctor,
    orderBy: { user: { createdAt: 'desc' } },
  });
  // Other people's visits only say that a time is taken: no name, reason, type or real id.
  const taken = await database.appointment.findMany({
    where: {
      doctorId: { in: doctors.map(({ id }) => id) },
      patientId: { not: patientId },
      status: { in: ['REQUESTED', 'CONFIRMED', 'COMPLETED'] },
      startsAt: { gte: new Date() },
    },
    select: { doctorId: true, startsAt: true },
  });
  return {
    ...nothing(),
    patients: [
      {
        ...patientView(patient, { contact: true, medical: true }),
        savedDoctorIds: saved.map(({ doctorId }) => doctorId),
      },
    ],
    doctors: doctors.map((doctor) => doctorView(doctor, false)),
    accounts: doctors.map(({ id, user }) => ({
      id,
      status: user.banned ? 'Suspended' : 'Active',
      registeredAt: '',
      lastLoginAt: '',
    })),
    appointments: [
      ...appointments.map(visitView),
      ...taken.map(({ doctorId, startsAt }, index) => ({
        id: `taken-${index}`,
        patientId: '',
        doctorId,
        date: dateKeyOf(startsAt),
        time: timeOf(startsAt),
        type: 'Consultation',
        reason: '',
        fee: null,
        status: 'Confirmed',
        createdAt: '',
        acceptedAt: '',
        hiddenForPatient: true,
      })),
    ],
    records: records.map(recordView),
    shares: shares.map(shareView),
    requests: requests.map(requestView),
    history: history.map(historyView),
    notices: notices.map(noticeView),
  };
}

async function forDoctor(database: Database, doctorId: string) {
  const mine = { where: { doctorId } };
  const [doctor, appointments, patients, shares, requests, notes, notices, activity] =
    await Promise.all([
      database.doctor.findUniqueOrThrow({ where: { id: doctorId }, include: withDoctor }),
      database.appointment.findMany({ ...mine, ...newest }),
      database.patient.findMany({
        where: { appointments: { some: { doctorId } } },
        include: { user: true },
        orderBy: { number: 'desc' },
      }),
      database.recordShare.findMany({
        where: usableBy(doctorId),
        ...newest,
        include: { records: { select: { recordId: true, record: true } } },
      }),
      database.recordRequest.findMany({ ...mine, ...newest }),
      database.careNote.findMany(mine),
      noticesOf(database, doctorId),
      database.doctorActivity.findMany({ ...mine, orderBy: { at: 'desc' }, take: MAX_ACTIVITY }),
    ]);
  const shareHistory = shares.filter((share) => share.includesHistory);
  const history = shareHistory.length
    ? await database.historyEntry.findMany({
        where: { patientId: { in: shareHistory.map(({ patientId }) => patientId) } },
        orderBy: { id: 'asc' },
      })
    : [];
  const verifiers = history
    .map((entry) => entry.verifiedById)
    .filter((id): id is string => id !== null && id !== doctorId);
  const colleagues = verifiers.length
    ? await database.doctor.findMany({ where: { id: { in: verifiers } }, include: withDoctor })
    : [];
  const accepted = new Set(
    appointments.filter((visit) => visit.acceptedAt).map((visit) => visit.patientId),
  );
  const records = new Map(
    shares.flatMap((share) => share.records.map(({ record }) => [record.id, record] as const)),
  );
  return {
    ...nothing(),
    doctors: [doctorView(doctor, true), ...colleagues.map((item) => doctorView(item, false))],
    // Someone who only asked for an appointment is shown without contact details.
    patients: patients.map((patient) =>
      patientView(patient, { contact: accepted.has(patient.id), medical: false }),
    ),
    appointments: appointments.map(visitView),
    records: [...records.values()].map(recordView),
    shares: shares.map(shareView),
    requests: requests.map(requestView),
    history: history.map(historyView),
    careNotes: notes.map((note) => ({ ...note, status: label.CARE_STATE[note.status] })),
    notices: notices.map(noticeView),
    activity: activity.map((item) => ({ ...item, kind: label.slug(item.kind), at: iso(item.at) })),
  };
}

/** No medical data at all: not even the reason or type of an appointment. */
async function forAdmin(database: Database, adminId: string) {
  const [patients, doctors, applications, appointments, audit, notices] = await Promise.all([
    database.patient.findMany({ include: { user: true }, orderBy: { number: 'desc' } }),
    database.doctor.findMany({
      include: withDoctor,
      orderBy: { user: { createdAt: 'desc' } },
    }),
    database.doctorApplication.findMany({ include: { documents: true } }),
    database.appointment.findMany({ ...newest, omit: { reason: true, type: true, fee: true } }),
    database.auditLog.findMany({ orderBy: [{ at: 'desc' }, { id: 'asc' }], take: MAX_AUDIT }),
    noticesOf(database, adminId),
  ]);
  return {
    ...nothing(),
    patients: patients.map((patient) => patientView(patient, { contact: true, medical: false })),
    doctors: doctors.map((doctor) => doctorView(doctor, true)),
    accounts: [...patients, ...doctors].map(({ id, user }) => ({
      id,
      status: user.banned ? 'Suspended' : 'Active',
      registeredAt: iso(user.createdAt),
      lastLoginAt: iso(user.lastLoginAt),
    })),
    applications: applications.map((item) => ({
      id: item.doctorId,
      submittedAt: iso(item.submittedAt),
      stage: label.STAGE[item.stage],
      reviewedAt: iso(item.reviewedAt),
      reason: item.reason,
      updatedAt: iso(item.correctedAt),
      details: {
        cnic: item.cnic,
        dateOfBirth: dayKey(item.dateOfBirth),
        gender: item.gender,
        college: item.college,
        graduationYear: String(item.graduationYear),
        licenseExpiry: dayKey(item.licenseExpiry),
      },
      documents: Object.keys(label.DOCUMENT_KIND).flatMap((kind) =>
        item.documents
          .filter((document) => document.kind === kind)
          .map((document) => ({
            kind: label.DOCUMENT_KIND[document.kind],
            fileName: document.fileName,
            fileId: document.storageKey ? document.id : '',
          })),
      ),
      requested: item.requestedDocuments.map((kind) => label.DOCUMENT_KIND[kind]),
      checks: item.checks.map((check) => label.REVIEW_CHECK[check]),
    })),
    appointments: appointments.map((visit) =>
      visitView({ ...visit, reason: '', type: 'CONSULTATION', fee: null }),
    ),
    audit: audit.map((entry) => ({
      id: entry.id,
      kind: label.slug(entry.kind),
      detail: entry.detail,
      actorId: entry.actorId ?? '',
      userId: entry.subjectId ?? '',
      at: iso(entry.at),
    })),
    adminNotices: notices.map((notice) => ({
      ...noticeView(notice),
      title: notice.title,
      userId: notice.aboutUserId ?? '',
    })),
  };
}

export const clinicFor = (database: Database, { id, role }: CurrentUser) =>
  ({ patient: forPatient, doctor: forDoctor, admin: forAdmin })[role](database, id);

/** Saved settings and the parts of a profile that only its owner needs. */
export async function settingsOf(database: Database, userId: string) {
  const user = await database.user.findUniqueOrThrow({
    where: { id: userId },
    include: {
      patient: { select: { emergencyName: true, emergencyPhone: true } },
      accounts: { where: { providerId: 'credential' }, select: { id: true } },
    },
  });
  return {
    preferences: { ...(user.preferences as object), ...user.patient },
    /** False for somebody who only signs in with Google. */
    hasPassword: user.accounts.length > 0,
    profile: {
      name: user.name,
      email: user.email,
      phone: user.phone,
      photo: uploadedPhoto(user.image),
    },
  };
}
