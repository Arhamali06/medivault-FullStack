import { randomUUID } from 'node:crypto';
import { Router } from 'express';
import { z } from 'zod';
import { discardFiles, type Context } from '../../lib/context.ts';
import { Events } from '../../lib/events.ts';
import { checkFile, recordUpload, sendFile } from '../../lib/files.ts';
import { HttpError, invalid, missing } from '../../lib/httpError.ts';
import { CATEGORY, valueOf } from '../../lib/labels.ts';
import * as rules from '../../lib/rules.ts';
import { BUCKETS } from '../../lib/storage.ts';
import { formatMoment, toDay, todayKey } from '../../lib/time.ts';
import { inTransaction, lockPatient } from '../../lib/transaction.ts';
import { currentUser } from '../../middleware/access.ts';
import { statusOf } from '../appointments/schedule.ts';
import { recordForDoctor } from '../sharing/access.service.ts';
import { removeEmptyShares } from '../sharing/sharing.service.ts';

const GONE = 'This record no longer exists.';
const NO_FILE = 'The file of this record is not available.';

const details = z.object({
  title: z
    .string()
    .trim()
    .min(1, 'Enter a title for the record.')
    .max(200, 'The title is too long.'),
  provider: rules.text('Provider', 200).default(''),
  category: z.string().transform((word, context) => {
    const value = valueOf(CATEGORY, word);
    if (value) return value;
    context.addIssue('Choose a category.');
    return z.NEVER;
  }),
  recordDate: rules
    .dateKey('Record date')
    .refine((key) => key <= todayKey(), 'Choose a record date that is not in the future.')
    .transform(toDay),
  description: rules.text('Description', 2000).default(''),
});

/** A patient's own records. Every query asks for the owner as well as the id. */
export function patientRecords(context: Context): Router {
  const { database, storage } = context;
  const router = Router();

  router.post('/', recordUpload.single('file'), async (req, res) => {
    const { id: patientId } = currentUser(res);
    if (!req.file) throw invalid('Choose a file.');
    const input = rules.parse(details, req.body);
    const file = checkFile(req.file);
    // The name of the file never becomes part of the key, because it can say something medical.
    const storageKey = `${patientId}/${randomUUID()}.${file.extension}`;
    await storage.save(BUCKETS.records, storageKey, file.content, file.mimeType);
    try {
      await inTransaction(database, async (tx) => {
        await tx.medicalRecord.create({
          data: {
            ...input,
            provider: input.provider || 'Uploaded by you',
            patientId,
            fileType: file.type,
            fileName: file.name,
            sizeBytes: file.content.length,
            storageKey,
          },
        });
        await new Events().notice(patientId, 'RECORD', '1 medical record uploaded.').save(tx);
      });
    } catch (error) {
      await discardFiles(context, BUCKETS.records, [storageKey]);
      throw error;
    }
    res.status(201).json({ ok: true });
  });

  router.patch('/:id', async (req, res) => {
    // The upload date, file and owner cannot be edited.
    const { count } = await database.medicalRecord.updateMany({
      where: { id: req.params.id, patientId: currentUser(res).id },
      data: rules.parse(details, req.body),
    });
    if (!count) throw missing(GONE);
    res.json({ ok: true });
  });

  router.delete('/:id', async (req, res) => {
    const { id: patientId } = currentUser(res);
    const storageKey = await inTransaction(database, async (tx) => {
      await lockPatient(tx, patientId);
      const record = await tx.medicalRecord.findFirst({ where: { id: req.params.id, patientId } });
      if (!record) throw missing(GONE);
      await tx.medicalRecord.delete({ where: { id: record.id } });
      await removeEmptyShares(tx, patientId);
      await new Events()
        .notice(patientId, 'RECORD', `Medical record "${record.title}" was deleted.`)
        .save(tx);
      return record.storageKey;
    });
    await discardFiles(context, BUCKETS.records, [storageKey]);
    res.json({ ok: true });
  });

  router.get('/:id/file', async (req, res) => {
    const record = await database.medicalRecord.findFirst({
      where: { id: req.params.id, patientId: currentUser(res).id },
    });
    if (!record) throw missing(GONE);
    const { storageKey: key, fileName: name } = record;
    const content = key && (await storage.read(BUCKETS.records, key));
    if (!content) throw missing(NO_FILE);
    sendFile(res, { content, key, name, download: req.query.download === '1' });
  });

  return router;
}

/** Files of records that a patient shared with the signed-in doctor. */
export function doctorRecords({ database, storage }: Context): Router {
  const router = Router();
  router.get('/:id/file', async (req, res) => {
    const doctor = currentUser(res);
    const download = req.query.download === '1';
    const check = async () => {
      const access = await recordForDoctor(database, doctor.id, req.params.id);
      if (!access) throw new HttpError(403, 'NOT_SHARED', 'This record is not shared with you.');
      if (download && !access.mayDownload) {
        throw new HttpError(
          403,
          'VIEW_ONLY',
          'The patient allows you to view this record, but not to download it.',
        );
      }
      return access;
    };
    const { record, patientName } = await check();
    const key = record.storageKey;
    const content = key && (await storage.read(BUCKETS.records, key));
    if (!content) throw missing(NO_FILE);
    await check(); // the patient may have ended the access while the file was loading
    const verb = download ? 'downloaded' : 'opened';
    await new Events()
      .audit(
        'RECORD_OPENED',
        `${doctor.name} ${verb} a medical record of ${patientName}.`,
        doctor.id,
        record.patientId,
      )
      .save(database);
    sendFile(res, { content, key, name: record.fileName, download });
  });
  return router;
}

/**
 * "Clear all data" of a patient. Appointments a doctor accepted stay in that doctor's history, so they
 * are only hidden here; the ones still to come are cancelled.
 */
export function clearPatientData(context: Context): Router {
  const { database } = context;
  const router = Router();
  router.delete('/', async (_req, res) => {
    const patient = currentUser(res);
    const patientId = patient.id;
    const keys = await inTransaction(database, async (tx) => {
      await lockPatient(tx, patientId);
      const files = await tx.medicalRecord.findMany({
        where: { patientId, storageKey: { not: null } },
        select: { storageKey: true },
      });
      const visits = await tx.appointment.findMany({
        where: { patientId, status: 'CONFIRMED' },
        include: { doctor: { select: { user: { select: { name: true } } } } },
      });
      const toCome = visits.filter((visit) => statusOf(visit) === 'CONFIRMED');
      await tx.recordShare.deleteMany({ where: { patientId } });
      await tx.medicalRecord.deleteMany({ where: { patientId } });
      await tx.recordRequest.deleteMany({ where: { patientId } });
      await tx.notification.deleteMany({ where: { userId: patientId } });
      await tx.appointment.deleteMany({ where: { patientId, acceptedAt: null } });
      await tx.appointment.updateMany({
        where: { id: { in: toCome.map(({ id }) => id) } },
        data: { status: 'CANCELLED' },
      });
      await tx.appointment.updateMany({ where: { patientId }, data: { hiddenForPatient: true } });
      const events = new Events();
      for (const visit of toCome) {
        events
          .notice(
            visit.doctorId,
            'APPOINTMENT',
            `${patient.name} cancelled the appointment for ${formatMoment(visit.startsAt)}.`,
          )
          .audit(
            'APPOINTMENT_CANCELLED',
            `${patient.name} cancelled an appointment with ${visit.doctor.user.name}.`,
            patientId,
            visit.doctorId,
          );
      }
      await events.save(tx);
      return files.map(({ storageKey }) => storageKey);
    });
    await discardFiles(context, BUCKETS.records, keys);
    res.json({ ok: true });
  });
  return router;
}
