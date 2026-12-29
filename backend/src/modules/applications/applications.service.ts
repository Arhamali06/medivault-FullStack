import { randomUUID } from 'node:crypto';
import { hashPassword } from 'better-auth/crypto';
import { z } from 'zod';
import type { DocumentKind } from '../../generated/prisma/enums.ts';
import { discardFiles, type Context } from '../../lib/context.ts';
import { Events } from '../../lib/events.ts';
import { checkFile, type CheckedFile } from '../../lib/files.ts';
import { invalid, refuse } from '../../lib/httpError.ts';
import { DOCUMENT_KIND } from '../../lib/labels.ts';
import * as rules from '../../lib/rules.ts';
import { BUCKETS } from '../../lib/storage.ts';
import { dateKeyFromToday, toDay, todayKey } from '../../lib/time.ts';
import { inTransaction, lockDoctor, violates, type Transaction } from '../../lib/transaction.ts';
import type { CurrentUser } from '../../middleware/access.ts';

/** Signing up, and the documents a doctor hands in to be verified. */

const DOCUMENT_FIELDS: Record<string, DocumentKind> = {
  cnicFront: 'CNIC_FRONT',
  cnicBack: 'CNIC_BACK',
  licenseFile: 'MEDICAL_LICENSE',
  degreeFile: 'DEGREE_CERTIFICATE',
  specializationFile: 'SPECIALIZATION_CERTIFICATE',
  experienceFile: 'EXPERIENCE_LETTER',
};
export const UPLOAD_FIELDS = Object.keys(DOCUMENT_FIELDS).map((name) => ({ name, maxCount: 1 }));

const GENERAL = 'General Physician';
/** The sign-up form asks for the field; everywhere else a doctor is shown by title. */
const SPECIALTY_OF: Record<string, string> = {
  Cardiology: 'Cardiologist',
  Dermatology: 'Dermatologist',
  Endocrinology: 'Endocrinologist',
  'General Medicine': GENERAL,
  Gynecology: 'Gynecologist',
  Neurology: 'Neurologist',
  Orthopedics: 'Orthopedic',
  Pediatrics: 'Pediatrician',
  Psychiatry: 'Psychiatrist',
  Other: 'Other Specialist',
};

export const requiredDocuments = (specialty: string): DocumentKind[] => [
  'CNIC_FRONT',
  'CNIC_BACK',
  'MEDICAL_LICENSE',
  'DEGREE_CERTIFICATE',
  ...(specialty === GENERAL ? [] : (['SPECIALIZATION_CERTIFICATE'] as const)),
];

const cnic = z
  .string('CNIC number is required')
  .regex(/^[1-9]\d{4}-\d{7}-\d$/, 'Enter all 13 digits, such as 34201-1234567-1');
const licenseNumber = z
  .string('License number is required')
  .trim()
  .regex(/^[A-Za-z0-9][A-Za-z0-9\s/-]{3,29}$/, 'Enter a valid license number (4–30 characters)');
const licenseExpiry = rules
  .dateKey('License expiry date')
  .refine((key) => key >= todayKey(), 'This license has expired. Renew it first');
const acceptTerms = z.literal(true, 'You must accept the Terms and Privacy Policy to continue');

export const patientBody = z.object({
  fullName: rules.fullName,
  email: rules.email,
  phone: rules.phone,
  dateOfBirth: rules.dateOfBirth,
  gender: rules.gender,
  bloodGroup: rules.bloodGroup,
  address: rules.text('Address', 300),
  password: rules.password,
  acceptTerms,
});

/** Comes as a form with files, so every value is text. */
export const doctorBody = z.object({
  fullName: rules.fullName,
  email: rules.email,
  phone: rules.phone,
  password: rules.password,
  acceptTerms: z.preprocess((value) => value === 'true', acceptTerms),
  cnic,
  dateOfBirth: rules.dateOfBirth.refine(
    (key) => key <= dateKeyFromToday(-22 * 365.25),
    'Doctors must be at least 22 years old',
  ),
  gender: rules.gender,
  city: rules.requiredText('City', 100),
  photo: rules.photo.default(''),
  licenseNumber,
  licenseExpiry,
  specialization: z
    .string()
    .refine((value) => Object.hasOwn(SPECIALTY_OF, value), 'Specialization is required'),
  qualifications: rules.requiredText('Qualifications', 300),
  college: rules.requiredText('Medical college'),
  graduationYear: z
    .string()
    .regex(/^(19|20)\d{2}$/, 'Enter the year with 4 digits')
    .transform(Number),
  experience: z
    .string()
    .regex(/^\d{1,2}$/, 'Enter whole years, such as 5')
    .transform(Number)
    .refine((years) => years <= 70, 'Enter whole years, such as 5'),
  hospital: rules.text('Hospital', 200),
});

/** Which column another account already uses, as a message for that field of the form. */
function explainDuplicate(error: unknown): never {
  if (violates(error, 'User_email') || violates(error, '"email"')) {
    const message = 'An account with this email already exists';
    throw refuse(`${message}.`, { email: message });
  }
  if (violates(error, 'DoctorApplication_cnic') || violates(error, '"cnic"')) {
    const message = 'A doctor with this CNIC is already registered';
    throw refuse(message, { cnic: message });
  }
  if (violates(error, 'Doctor_licenseNumber')) {
    const message = 'A doctor with this PMDC number is already registered';
    throw refuse(message, { licenseNumber: message });
  }
  throw error;
}

/** The account and its password. Only the hash of the password is stored. */
async function createUser(
  tx: Transaction,
  user: {
    id: string;
    role: 'patient' | 'doctor';
    name: string;
    email: string;
    phone: string;
    address: string;
    image?: string | null;
  },
  passwordHash: string,
): Promise<void> {
  await tx.user.create({ data: user });
  await tx.account.create({
    data: {
      userId: user.id,
      accountId: user.id,
      providerId: 'credential',
      password: passwordHash,
    },
  });
}

export async function registerPatient(
  { database }: Context,
  input: z.infer<typeof patientBody>,
): Promise<void> {
  const id = randomUUID();
  const passwordHash = await hashPassword(input.password);
  const { fullName: name, email, phone, address, gender, bloodGroup, dateOfBirth } = input;
  await inTransaction(database, async (tx) => {
    await createUser(tx, { id, role: 'patient', name, email, phone, address }, passwordHash);
    await tx.patient.create({
      data: { id, gender, bloodGroup, dateOfBirth: toDay(dateOfBirth) },
    });
    await new Events()
      .audit('PATIENT_REGISTERED', `${name} joined MediVault.`, id)
      .adminNotice('USER', 'New patient registration', `${name} created a patient account.`, id)
      .save(tx);
  }).catch(explainDuplicate);
}

type Uploads = Record<string, Express.Multer.File[] | undefined>;
interface Document {
  kind: DocumentKind;
  file: CheckedFile;
  storageKey: string;
}

/** Checks the files of a form. They get a new random name, so a key never shows what is in it. */
function readDocuments(doctorId: string, uploads: Uploads, needed: DocumentKind[]): Document[] {
  const documents = Object.entries(DOCUMENT_FIELDS).flatMap<Document>(([field, kind]) => {
    const upload = uploads[field]?.[0];
    if (!upload) {
      if (!needed.includes(kind)) return [];
      const message = `${DOCUMENT_KIND[kind]} is required`;
      throw invalid(message, { [field]: message });
    }
    const file = checkFile(upload, field);
    return [{ kind, file, storageKey: `${doctorId}/${randomUUID()}.${file.extension}` }];
  });
  documents.forEach(({ file, kind }, index) => {
    const other = documents.slice(0, index).find((item) => item.file.content.equals(file.content));
    if (!other) return;
    const field = Object.keys(DOCUMENT_FIELDS).find((key) => DOCUMENT_FIELDS[key] === kind)!;
    const message = `You already added this file as ${DOCUMENT_KIND[other.kind]}`;
    throw invalid(message, { [field]: message });
  });
  return documents;
}

const documentRow = (applicationId: string, { kind, file, storageKey }: Document) => ({
  applicationId,
  kind,
  storageKey,
  fileName: file.name,
  mimeType: file.mimeType,
  sizeBytes: file.content.length,
});

/** Stores the files, then saves the rows. When either fails, no file is left behind. */
async function withStoredDocuments<T>(
  context: Context,
  documents: Document[],
  save: () => Promise<T>,
): Promise<T> {
  try {
    await Promise.all(
      documents.map(({ storageKey, file }) =>
        context.storage.save(BUCKETS.documents, storageKey, file.content, file.mimeType),
      ),
    );
    return await save();
  } catch (error) {
    const keys = documents.map(({ storageKey }) => storageKey);
    await discardFiles(context, BUCKETS.documents, keys);
    throw error;
  }
}

/** The hours a new doctor starts with: 9–12 and 14–17, Sunday off. */
const defaultHours = (doctorId: string) =>
  [0, 1, 2, 3, 4, 5].flatMap((weekday) => [
    { doctorId, weekday, fromMinute: 540, toMinute: 720 },
    { doctorId, weekday, fromMinute: 840, toMinute: 1020 },
  ]);

/** The doctor starts as pending: hidden from patients until an administrator decides. */
export async function registerDoctor(
  context: Context,
  input: z.infer<typeof doctorBody>,
  uploads: Uploads,
): Promise<void> {
  const { database } = context;
  const id = randomUUID();
  const specialty = SPECIALTY_OF[input.specialization]!;
  const documents = readDocuments(id, uploads, requiredDocuments(specialty));
  const name = /^dr\b/i.test(input.fullName) ? input.fullName : `Dr. ${input.fullName}`;
  const passwordHash = await hashPassword(input.password);
  const save = () =>
    inTransaction(database, async (tx) => {
      const { email, phone, photo } = input;
      const address = `${input.city}, Pakistan`;
      await createUser(
        tx,
        { id, role: 'doctor', name, email, phone, address, image: photo || null },
        passwordHash,
      );
      await tx.doctor.create({
        data: {
          id,
          displayName: name,
          specialty,
          qualifications: input.qualifications,
          experienceYears: input.experience,
          hospital: input.hospital || 'Not provided',
          licenseNumber: input.licenseNumber,
          unavailableMessage:
            'I am unavailable today due to an emergency. Please select another available date. Sorry for the inconvenience.',
        },
      });
      await tx.workingHours.createMany({ data: defaultHours(id) });
      await tx.doctorApplication.create({
        data: {
          doctorId: id,
          cnic: input.cnic,
          dateOfBirth: toDay(input.dateOfBirth),
          gender: input.gender,
          college: input.college,
          graduationYear: input.graduationYear,
          licenseExpiry: toDay(input.licenseExpiry),
        },
      });
      await tx.doctorDocument.createMany({
        data: documents.map((item) => documentRow(id, item)),
      });
      await new Events()
        .audit('DOCTOR_REGISTERED', `${name} registered and applied for verification.`, id)
        .adminNotice(
          'VERIFICATION',
          'New doctor application',
          `${name} is waiting for verification.`,
          id,
        )
        .save(tx);
    });
  await withStoredDocuments(context, documents, save).catch(explainDuplicate);
}

const NOT_OPEN = 'This request is no longer open. Sign in again to see your application.';

/** What the administrator wants to have again, for the doctor who owns the application. */
export async function correctionOf({ database }: Context, doctorId: string) {
  const application = await database.doctorApplication.findUnique({
    where: { doctorId },
    include: { doctor: { select: { licenseNumber: true, verification: true } } },
  });
  const isOpen =
    application?.stage === 'CHANGES_REQUESTED' && application.doctor.verification === 'PENDING';
  return isOpen
    ? {
        reason: application.reason,
        requested: application.requestedDocuments,
        cnic: application.cnic,
        licenseNumber: application.doctor.licenseNumber,
        licenseExpiry: application.licenseExpiry,
      }
    : null;
}

/** Replaces the requested documents. The administrator has to check everything again. */
export async function correctApplication(
  context: Context,
  doctor: CurrentUser,
  body: unknown,
  uploads: Uploads,
): Promise<void> {
  const open = await correctionOf(context, doctor.id);
  if (!open) throw refuse(NOT_OPEN);
  const { requested } = open;
  // Only the numbers printed on the requested documents can change.
  const changes = rules.parse(
    z.object({
      ...(requested.includes('CNIC_FRONT') && { cnic }),
      ...(requested.includes('MEDICAL_LICENSE') && { licenseNumber, licenseExpiry }),
    }),
    body,
  ) as { cnic?: string; licenseNumber?: string; licenseExpiry?: string };
  const documents = readDocuments(doctor.id, uploads, requested).filter(({ kind }) =>
    requested.includes(kind),
  );
  const replaced = await withStoredDocuments(context, documents, () =>
    inTransaction(context.database, async (tx) => {
      await lockDoctor(tx, doctor.id);
      const { count } = await tx.doctorApplication.updateMany({
        where: {
          doctorId: doctor.id,
          stage: 'CHANGES_REQUESTED',
          doctor: { verification: 'PENDING' },
        },
        data: {
          stage: 'UNDER_REVIEW',
          reason: '',
          correctedAt: new Date(),
          requestedDocuments: [],
          checks: [],
          ...(changes.cnic && { cnic: changes.cnic }),
          ...(changes.licenseExpiry && { licenseExpiry: toDay(changes.licenseExpiry) }),
        },
      });
      if (!count) throw refuse(NOT_OPEN);
      if (changes.licenseNumber) {
        await tx.doctor.update({
          where: { id: doctor.id },
          data: { licenseNumber: changes.licenseNumber },
        });
      }
      const old = { applicationId: doctor.id, kind: { in: documents.map(({ kind }) => kind) } };
      const before = await tx.doctorDocument.findMany({ where: old });
      await tx.doctorDocument.deleteMany({ where: old });
      await tx.doctorDocument.createMany({
        data: documents.map((item) => documentRow(doctor.id, item)),
      });
      await new Events()
        .audit('DOCUMENTS_UPDATED', `${doctor.name} sent the requested documents.`, doctor.id)
        .adminNotice(
          'VERIFICATION',
          'Doctor sent new documents',
          `${doctor.name} sent the documents you asked for.`,
          doctor.id,
        )
        .save(tx);
      return before.map(({ storageKey }) => storageKey);
    }),
  ).catch(explainDuplicate);
  await discardFiles(context, BUCKETS.documents, replaced);
}
