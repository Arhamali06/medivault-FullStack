import type { RecordCategory, SharePermission } from '../../generated/prisma/enums.ts';
import type { Database } from '../../lib/database.ts';
import { Events } from '../../lib/events.ts';
import { missing, refuse } from '../../lib/httpError.ts';
import { MEDICAL_HISTORY } from '../../lib/labels.ts';
import { dateKeyOf, formatDay, toDay, todayKey } from '../../lib/time.ts';
import { inTransaction, lockPatient, type Transaction } from '../../lib/transaction.ts';
import type { CurrentUser } from '../../middleware/access.ts';
import { isAssociated, statusOf } from '../appointments/schedule.ts';
import { activeShare } from './access.service.ts';

/** Permissions a patient gives and ends, and the requests of doctors for them. */

/** "2 medical records and medical history" */
function describeShared(count: number, history: boolean): string {
  return [
    count > 0 && `${count} medical record${count === 1 ? '' : 's'}`,
    history && 'medical history',
  ]
    .filter(Boolean)
    .join(' and ');
}

const nameOf = async (tx: Transaction, id: string): Promise<string> =>
  (await tx.user.findUnique({ where: { id }, select: { name: true } }))?.name ?? 'the doctor';

/** Shares without anything left in them disappear. */
export const removeEmptyShares = (tx: Transaction, patientId: string) =>
  tx.recordShare.deleteMany({
    where: { patientId, revokedAt: null, includesHistory: false, records: { none: {} } },
  });

/** Takes records out of the active shares with one doctor. */
async function takeBack(
  tx: Transaction,
  who: { patientId: string; doctorId: string },
  recordIds: string[],
  history: boolean,
  exceptShareId?: string,
): Promise<void> {
  const where = { ...who, revokedAt: null, ...(exceptShareId && { id: { not: exceptShareId } }) };
  if (recordIds.length) {
    await tx.sharedRecord.deleteMany({ where: { recordId: { in: recordIds }, share: where } });
  }
  if (history) await tx.recordShare.updateMany({ where, data: { includesHistory: false } });
  await tx.recordShare.deleteMany({
    where: { ...where, includesHistory: false, records: { none: {} } },
  });
}

/* ---- Requests of doctors ---- */

const REQUEST_CLOSED = 'This request is no longer open.';

/** A request can be answered until its appointment is over or cancelled. */
async function openRequest(
  tx: Transaction,
  where: { id?: string; patientId?: string; doctorId?: string },
) {
  const found = await tx.recordRequest.findMany({
    where: { ...where, status: 'PENDING' },
    include: { appointment: true },
  });
  return (
    found.find(({ appointment }) => !appointment || statusOf(appointment) === 'CONFIRMED') ?? null
  );
}

export function askForRecords(
  database: Database,
  doctor: CurrentUser,
  draft: {
    patientId: string;
    categories: RecordCategory[];
    includesHistory: boolean;
    detail: string;
    reason: string;
    appointmentId: string;
  },
): Promise<void> {
  const { patientId, appointmentId, ...details } = draft;
  return inTransaction(database, async (tx) => {
    await lockPatient(tx, patientId);
    if (!(await isAssociated(tx, doctor.id, patientId))) {
      throw refuse(
        'You can ask for records after you have accepted an appointment with this patient.',
      );
    }
    const visit = appointmentId
      ? await tx.appointment.findFirst({
          where: { id: appointmentId, doctorId: doctor.id, patientId },
        })
      : null;
    if (appointmentId && (!visit || statusOf(visit) !== 'CONFIRMED')) {
      throw refuse('Choose an upcoming appointment with this patient.');
    }
    if (await openRequest(tx, { doctorId: doctor.id, patientId })) {
      throw refuse('This patient has not answered your last request yet.');
    }
    const request = await tx.recordRequest.create({
      data: { ...details, patientId, doctorId: doctor.id, appointmentId: visit?.id ?? null },
    });
    const patientName = await nameOf(tx, patientId);
    const before = visit ? ` before ${formatDay(dateKeyOf(visit.startsAt))}` : '';
    await new Events()
      .audit(
        'ACCESS_REQUESTED',
        `${doctor.name} asked ${patientName} for medical records.`,
        doctor.id,
        patientId,
      )
      .notice(
        patientId,
        'RECORD',
        `${doctor.name} asks you to share medical records${before}.`,
        request.id,
      )
      .activity(doctor.id, 'ACCESS', 'Records requested', `from ${patientName}`)
      .save(tx);
  });
}

/** The doctor takes a request back. */
export function cancelRequest(database: Database, doctor: CurrentUser, id: string): Promise<void> {
  return inTransaction(database, async (tx) => {
    const found = await tx.recordRequest.findFirst({
      where: { id, doctorId: doctor.id },
      select: { patientId: true },
    });
    if (!found) throw missing(REQUEST_CLOSED);
    await lockPatient(tx, found.patientId);
    if (!(await openRequest(tx, { id, doctorId: doctor.id }))) throw refuse(REQUEST_CLOSED);
    await tx.recordRequest.update({ where: { id }, data: { status: 'CANCELLED' } });
    await new Events()
      .notice(
        found.patientId,
        'RECORD',
        `${doctor.name} withdrew the request for medical records.`,
        id,
      )
      .save(tx);
  });
}

/** Declining does not touch the appointment. */
export function declineRequest(
  database: Database,
  patient: CurrentUser,
  id: string,
  reply: string,
): Promise<void> {
  return inTransaction(database, async (tx) => {
    await lockPatient(tx, patient.id);
    const request = await openRequest(tx, { id, patientId: patient.id });
    if (!request) throw refuse(REQUEST_CLOSED);
    await tx.recordRequest.update({ where: { id }, data: { status: 'DECLINED', reply } });
    const { doctorId } = request;
    await new Events()
      .audit(
        'ACCESS_DECLINED',
        `${patient.name} declined a request from ${await nameOf(tx, doctorId)}.`,
        patient.id,
        doctorId,
      )
      .notice(doctorId, 'RECORD', `${patient.name} declined your request for medical records.`, id)
      .activity(doctorId, 'ACCESS', 'Record request declined', `by ${patient.name}`)
      .save(tx);
  });
}

/* ---- Sharing ---- */

export interface ShareInput {
  doctorId: string;
  /** Ids of records; MEDICAL_HISTORY stands for the medical history. */
  recordIds: string[];
  permission: SharePermission;
  expiresAt: string;
  /** Set when this answers a doctor's record request. */
  requestId?: string | undefined;
}

/** Returns true when exactly these records were already shared and only the settings changed. */
export function shareRecords(
  database: Database,
  patient: CurrentUser,
  input: ShareInput,
): Promise<boolean> {
  const { doctorId, permission, expiresAt, requestId } = input;
  const patientId = patient.id;
  return inTransaction(database, async (tx) => {
    await lockPatient(tx, patientId);
    if (requestId && !(await openRequest(tx, { id: requestId, patientId, doctorId }))) {
      throw refuse(REQUEST_CLOSED);
    }
    if (!(await isAssociated(tx, doctorId, patientId))) {
      throw refuse('You can share records after this doctor has accepted an appointment with you.');
    }
    if (expiresAt <= todayKey()) throw refuse('Choose an expiry date after today.');
    // Only the patient's own records count, whatever ids were sent.
    const own = await tx.medicalRecord.findMany({
      where: { patientId, id: { in: input.recordIds } },
      select: { id: true },
    });
    const recordIds = own.map(({ id }) => id);
    const history =
      input.recordIds.includes(MEDICAL_HISTORY) &&
      (await tx.historyEntry.count({ where: { patientId } })) > 0;
    if (!recordIds.length && !history) {
      throw refuse('Select at least one record or your medical history.');
    }

    const active = await tx.recordShare.findMany({
      where: { ...activeShare(), patientId, doctorId },
      include: { records: { select: { recordId: true } } },
    });
    const same = active.find(
      (share) =>
        share.includesHistory === history &&
        share.records.length === recordIds.length &&
        share.records.every(({ recordId }) => recordIds.includes(recordId)),
    );
    const settings = { permission, expiresOn: toDay(expiresAt) };
    const doctorName = await nameOf(tx, doctorId);
    const what = describeShared(recordIds.length, history);
    const answer = `${patient.name} answered your request and shared ${what} with you.`;
    const events = new Events().audit(
      'ACCESS_GRANTED',
      `${patient.name} gave ${doctorName} access to ${what}.`,
      patientId,
      doctorId,
    );
    if (requestId) {
      await tx.recordRequest.update({ where: { id: requestId }, data: { status: 'SHARED' } });
    }
    if (same) {
      await tx.recordShare.update({ where: { id: same.id }, data: settings });
      events.notice(patientId, 'RECORD', `Sharing settings for ${doctorName} were updated.`);
      if (requestId) events.notice(doctorId, 'RECORD', answer, requestId);
    } else {
      const share = await tx.recordShare.create({
        data: { ...settings, patientId, doctorId, includesHistory: history },
      });
      if (recordIds.length) {
        await tx.sharedRecord.createMany({
          data: recordIds.map((recordId) => ({ shareId: share.id, recordId, patientId })),
        });
      }
      // The newest permission replaces older ones, so one record never has two for the same doctor.
      await takeBack(tx, { patientId, doctorId }, recordIds, history, share.id);
      events
        .notice(patientId, 'RECORD', `You shared ${what} with ${doctorName}.`)
        .notice(
          doctorId,
          'RECORD',
          requestId ? answer : `${patient.name} shared ${what} with you.`,
          requestId,
        )
        .activity(doctorId, 'ACCESS', 'Medical information shared', `by ${patient.name}`);
    }
    await events.save(tx);
    return Boolean(same);
  });
}

/** Ends access at once: for the whole share, or for one record of it. */
export function revokeShare(
  database: Database,
  patient: CurrentUser,
  shareId: string,
  item?: string,
): Promise<void> {
  const patientId = patient.id;
  return inTransaction(database, async (tx) => {
    await lockPatient(tx, patientId);
    const share = await tx.recordShare.findFirst({
      where: { id: shareId, patientId, revokedAt: null },
      include: { records: { select: { recordId: true } } },
    });
    if (!share) throw missing('This access has already ended.');
    const all = share.records.map(({ recordId }) => recordId);
    if (item && !(item === MEDICAL_HISTORY ? share.includesHistory : all.includes(item))) {
      throw missing('This access has already ended.');
    }
    const { doctorId } = share;
    const single = item !== undefined && all.length + Number(share.includesHistory) > 1;
    const recordIds = single ? all.filter((id) => id === item) : all;
    const history = single ? item === MEDICAL_HISTORY : share.includesHistory;
    if (!single) {
      await tx.recordShare.update({ where: { id: shareId }, data: { revokedAt: new Date() } });
    }
    // Also takes them out of any other active share with the same doctor.
    await takeBack(tx, { patientId, doctorId }, recordIds, history);

    const doctorName = await nameOf(tx, doctorId);
    const what = describeShared(recordIds.length, history);
    await new Events()
      .notice(
        patientId,
        'RECORD',
        single
          ? `${doctorName} can no longer open ${history ? 'your medical history' : 'one of your records'}.`
          : `Access for ${doctorName} was revoked.`,
      )
      .notice(doctorId, 'RECORD', `${patient.name} ended your access to ${what}.`)
      .audit(
        'ACCESS_ENDED',
        `${patient.name} ended access of ${doctorName} to ${what}.`,
        patientId,
        doctorId,
      )
      .activity(doctorId, 'ACCESS', 'Record access ended', `by ${patient.name}`)
      .save(tx);
  });
}
