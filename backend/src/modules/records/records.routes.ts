import { randomUUID } from 'node:crypto';
import { Router } from 'express';
import { z } from 'zod';
import { AiProblem } from '../../lib/aiService.ts';
import { discardFiles, type Context } from '../../lib/context.ts';
import { Events } from '../../lib/events.ts';
import { checkFile, recordUpload, sendFile } from '../../lib/files.ts';
import { HttpError, invalid, missing, refuse } from '../../lib/httpError.ts';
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
  const { database, storage, summaries } = context;
  const router = Router();

  router.post('/', recordUpload.single('file'), async (req, res) => {
    const { id: patientId } = currentUser(res);
    if (!req.file) throw invalid('Choose a file.');
    const input = rules.parse(details, req.body);
    const file = checkFile(req.file);
    const wantsSummary = summaries !== null && req.body.summarize === 'yes';
    // The name of the file never becomes part of the key, because it can say something medical.
    const storageKey = `${patientId}/${randomUUID()}.${file.extension}`;
    await storage.save(BUCKETS.records, storageKey, file.content, file.mimeType);
    let id: string;
    try {
      id = await inTransaction(database, async (tx) => {
        const record = await tx.medicalRecord.create({
          data: {
            ...input,
            provider: input.provider || 'Uploaded by you',
            patientId,
            fileType: file.type,
            fileName: file.name,
            sizeBytes: file.content.length,
            storageKey,
            status: wantsSummary ? 'PROCESSING' : 'NOT_PROCESSED',
          },
        });
        await new Events().notice(patientId, 'RECORD', '1 medical record uploaded.').save(tx);
        return record.id;
      });
    } catch (error) {
      await discardFiles(context, BUCKETS.records, [storageKey]);
      throw error;
    }
    if (wantsSummary) summaries.start(id);
    res.status(201).json({ ok: true });
  });

  /** Writes the summary of a record that has none. The answer does not wait for it. */
  router.post('/:id/summary', async (req, res) => {
    const where = { id: req.params.id, patientId: currentUser(res).id };
    if (!(await database.medicalRecord.count({ where }))) throw missing(GONE);
    if (!summaries) throw new HttpError(503, 'AI_OFF', 'Summaries are not set up.');
    const { count } = await database.medicalRecord.updateMany({
      where: { ...where, storageKey: { not: null }, status: { in: ['NOT_PROCESSED', 'FAILED'] } },
      data: { status: 'PROCESSING', summary: '', findings: [] },
    });
    if (!count) throw refuse('This record already has a summary, or it has no file.');
    summaries.start(req.params.id);
    res.status(202).json({ ok: true });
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

/** What went wrong with the file itself. For anything else the reason only goes to the log. */
const FILE_PROBLEMS: Record<string, string> = {
  PASSWORD: 'This PDF is protected with a password, so its details could not be read.',
  DAMAGED: 'This file could not be opened. Check that it is not damaged.',
  TOO_LARGE: 'This picture is too large to read.',
};

/**
 * Suggests the details of a file before it is uploaded. Nothing is saved here: the patient checks the
 * suggestion and then sends the file with the details that are right.
 */
export function recordSuggestions({ ai, logger }: Context): Router {
  const router = Router();
  router.post('/', recordUpload.single('file'), async (req, res) => {
    if (!req.file) throw invalid('Choose a file.');
    const file = checkFile(req.file);
    if (!ai) throw new HttpError(503, 'AI_OFF', 'Reading documents is not set up.');
    try {
      const found = await ai.suggest(file.content);
      const date = found.record_date ?? '';
      res.json({
        title: found.title ?? '',
        category: found.category ? CATEGORY[found.category] : '',
        recordDate: date <= todayKey() ? date : '',
        provider: found.provider ?? '',
      });
    } catch (error) {
      if (!(error instanceof AiProblem)) throw error;
      const problem = FILE_PROBLEMS[error.code];
      if (problem) throw new HttpError(422, 'UNREADABLE', problem);
      logger.warn({ code: error.code }, 'The AI service did not answer');
      throw new HttpError(503, 'AI_UNAVAILABLE', 'The document could not be read just now.');
    }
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
