import type { AppointmentStatus, AuditKind, VisitType } from '../../generated/prisma/enums.ts';
import type { Appointment } from '../../generated/prisma/client.ts';
import type { Database } from '../../lib/database.ts';
import { Events } from '../../lib/events.ts';
import { missing, refuse } from '../../lib/httpError.ts';
import { VISIT_STATUS } from '../../lib/labels.ts';
import { dateKeyFromToday, dateKeyOf, formatMoment, todayKey, visitTimes } from '../../lib/time.ts';
import {
  inTransaction,
  lockDoctor,
  lockPatient,
  violates,
  type Transaction,
} from '../../lib/transaction.ts';
import type { CurrentUser } from '../../middleware/access.ts';
import {
  HOLDS_SLOT,
  closedReason,
  isAssociated,
  isSlot,
  statusOf,
  type DoctorWithHours,
} from './schedule.ts';

/** Everything that can happen to an appointment. */

const NOT_YOURS = 'This appointment does not exist or is assigned to another doctor.';
const PATIENT_BUSY = 'This patient already has an appointment at that time.';
/** Patients can book up to a year ahead. */
const MAX_DAYS_AHEAD = 365;

/** The database has the last word when two people choose the same time at the same moment. */
async function explained<T>(taken: string, busy: string, action: () => Promise<T>): Promise<T> {
  try {
    return await action();
  } catch (error) {
    if (violates(error, 'Appointment_doctor_no_overlap')) throw refuse(taken);
    if (violates(error, 'Appointment_patient_no_overlap')) throw refuse(busy);
    throw error;
  }
}

const doctorWithHours = async (
  tx: Transaction,
  id: string,
): Promise<(DoctorWithHours & { user: { name: string; banned: boolean } }) | null> =>
  tx.doctor.findUnique({
    where: { id },
    include: { workingHours: true, user: { select: { name: true, banned: true } } },
  });

const visitWithNames = (
  tx: Transaction,
  where: { id: string; doctorId?: string; patientId?: string },
) =>
  tx.appointment.findFirst({
    where,
    include: {
      patient: { select: { user: { select: { name: true } } } },
      doctor: { select: { user: { select: { name: true } } } },
    },
  });

const slotIsTaken = async (
  tx: Transaction,
  doctorId: string,
  startsAt: Date,
  endsAt: Date,
  exceptId?: string,
): Promise<boolean> =>
  (await tx.appointment.count({
    where: {
      doctorId,
      status: { in: [...HOLDS_SLOT] },
      startsAt: { lt: endsAt },
      endsAt: { gt: startsAt },
      ...(exceptId && { id: { not: exceptId } }),
    },
  })) > 0;

export function requestAppointment(
  database: Database,
  patient: CurrentUser,
  request: { doctorId: string; date: string; time: string; reason: string },
): Promise<void> {
  const { doctorId, date, time, reason } = request;
  const TAKEN = 'This time slot is already taken. Choose another slot.';
  const BUSY = 'You already have an appointment at this time. Choose another slot.';
  return explained(TAKEN, BUSY, () =>
    inTransaction(database, async (tx) => {
      await lockPatient(tx, patient.id);
      await lockDoctor(tx, doctorId); // two patients who choose the same time wait for each other
      const doctor = await doctorWithHours(tx, doctorId);
      if (!doctor || doctor.verification !== 'VERIFIED' || doctor.user.banned) {
        throw refuse('This doctor cannot be booked.');
      }
      const { startsAt, endsAt } = visitTimes(date, time);
      if (startsAt <= new Date()) {
        throw refuse('That time has already passed. Choose a later slot.');
      }
      if (date > dateKeyFromToday(MAX_DAYS_AHEAD)) {
        throw refuse('Choose a date within the next year.');
      }
      if (closedReason(doctor, date)) {
        throw refuse(`${doctor.user.name} is not available on that date. Choose another date.`);
      }
      const day = visitTimes(date, '12:00 AM').startsAt;
      const sameDay = await tx.appointment.count({
        where: {
          patientId: patient.id,
          doctorId,
          status: { in: ['REQUESTED', 'CONFIRMED'] },
          startsAt: { gte: day, lt: new Date(day.getTime() + 86_400_000) },
          endsAt: { gt: new Date() },
        },
      });
      if (sameDay) {
        throw refuse(
          `You already have an appointment or an open request with ${doctor.user.name} on this day.`,
        );
      }
      if (!isSlot(doctor, date, time) || (await slotIsTaken(tx, doctorId, startsAt, endsAt))) {
        throw refuse(TAKEN);
      }
      await tx.appointment.create({
        data: { patientId: patient.id, doctorId, startsAt, endsAt, reason, fee: doctor.fee },
      });
      const when = formatMoment(startsAt);
      await new Events()
        .notice(
          patient.id,
          'APPOINTMENT',
          `Appointment requested with ${doctor.user.name} for ${when}.`,
        )
        .notice(doctorId, 'APPOINTMENT', `${patient.name} requested an appointment for ${when}.`)
        .audit(
          'APPOINTMENT_REQUESTED',
          `${patient.name} requested an appointment with ${doctor.user.name}.`,
          patient.id,
          doctorId,
        )
        .activity(doctorId, 'APPOINTMENT', 'Appointment requested', `by ${patient.name}`)
        .save(tx);
    }),
  );
}

export function cancelByPatient(
  database: Database,
  patient: CurrentUser,
  id: string,
): Promise<void> {
  return inTransaction(database, async (tx) => {
    await lockPatient(tx, patient.id);
    const visit = await visitWithNames(tx, { id, patientId: patient.id });
    if (!visit) throw missing('This appointment no longer exists.');
    if (!['REQUESTED', 'CONFIRMED'].includes(statusOf(visit))) {
      throw refuse('This appointment can no longer be cancelled.');
    }
    await tx.appointment.update({ where: { id }, data: { status: 'CANCELLED' } });
    const doctorName = visit.doctor.user.name;
    await new Events()
      .notice(patient.id, 'APPOINTMENT', `Appointment with ${doctorName} was cancelled.`)
      .notice(
        visit.doctorId,
        'APPOINTMENT',
        `${patient.name} cancelled the appointment for ${formatMoment(visit.startsAt)}.`,
      )
      .audit(
        'APPOINTMENT_CANCELLED',
        `${patient.name} cancelled an appointment with ${doctorName}.`,
        patient.id,
        visit.doctorId,
      )
      .activity(visit.doctorId, 'APPOINTMENT', 'Appointment cancelled', `by ${patient.name}`)
      .save(tx);
  });
}

/** Tells both sides about a confirmed appointment. */
function confirmedEvents(
  doctor: CurrentUser,
  patient: { id: string; name: string },
  startsAt: Date,
  verb: 'accepted' | 'booked' | 'rescheduled',
  text: string,
  isNewPatient: boolean,
): Events {
  const when = formatMoment(startsAt);
  const events = new Events()
    .activity(doctor.id, 'APPOINTMENT', `Appointment ${verb}`, `for ${patient.name}`)
    .audit(
      verb === 'rescheduled' ? 'APPOINTMENT_MOVED' : 'APPOINTMENT_ACCEPTED',
      `${doctor.name} ${verb} an appointment with ${patient.name}.`,
      doctor.id,
      patient.id,
    )
    .notice(doctor.id, 'APPOINTMENT', `Appointment with ${patient.name} confirmed for ${when}.`)
    .notice(patient.id, 'APPOINTMENT', `Your appointment with ${doctor.name} for ${when} ${text}.`);
  return isNewPatient ? events.activity(doctor.id, 'PATIENT', 'New patient', patient.name) : events;
}

/** Loads a visit of this doctor and makes other changes for the same patient wait. */
async function ownVisit(tx: Transaction, doctorId: string, id: string) {
  const found = await tx.appointment.findFirst({
    where: { id, doctorId },
    select: { patientId: true },
  });
  if (!found) throw missing(NOT_YOURS);
  await lockPatient(tx, found.patientId);
  const visit = await visitWithNames(tx, { id, doctorId });
  if (!visit) throw missing(NOT_YOURS);
  return visit;
}

const accepted = (visit: Pick<Appointment, 'acceptedAt'>) => ({
  status: 'CONFIRMED' as const,
  acceptedAt: visit.acceptedAt ?? new Date(),
});

/** Accepting is what makes the patient one of this doctor's patients. */
export function acceptAppointment(
  database: Database,
  doctor: CurrentUser,
  id: string,
): Promise<void> {
  return inTransaction(database, async (tx) => {
    const visit = await ownVisit(tx, doctor.id, id);
    if (statusOf(visit) !== 'REQUESTED') throw refuse('This request can no longer be answered.');
    const isNew = !(await isAssociated(tx, doctor.id, visit.patientId));
    await tx.appointment.update({ where: { id }, data: accepted(visit) });
    const patient = { id: visit.patientId, name: visit.patient.user.name };
    await confirmedEvents(doctor, patient, visit.startsAt, 'accepted', 'was accepted', isNew).save(
      tx,
    );
  });
}

export type DoctorChange = Extract<
  AppointmentStatus,
  'REJECTED' | 'CANCELLED' | 'COMPLETED' | 'NO_SHOW'
>;
/** Which shown statuses a doctor may move from. Everything else is final. */
const ALLOWED_FROM: Record<DoctorChange, string[]> = {
  REJECTED: ['REQUESTED', 'EXPIRED'],
  CANCELLED: ['CONFIRMED'],
  COMPLETED: ['CONFIRMED'],
  NO_SHOW: ['COMPLETED'],
};
const AUDIT_KIND: Record<DoctorChange, AuditKind> = {
  REJECTED: 'APPOINTMENT_REJECTED',
  CANCELLED: 'APPOINTMENT_CANCELLED',
  COMPLETED: 'APPOINTMENT_COMPLETED',
  NO_SHOW: 'APPOINTMENT_COMPLETED',
};

export function setStatus(
  database: Database,
  doctor: CurrentUser,
  id: string,
  status: DoctorChange,
): Promise<void> {
  return inTransaction(database, async (tx) => {
    const visit = await ownVisit(tx, doctor.id, id);
    const shown = statusOf(visit);
    const word = VISIT_STATUS[status].toLowerCase();
    if (!ALLOWED_FROM[status].includes(shown)) {
      const now = shown === 'EXPIRED' ? 'expired' : VISIT_STATUS[shown].toLowerCase();
      throw refuse(`An appointment that is ${now} cannot be changed to ${word}.`);
    }
    if (status === 'COMPLETED' && dateKeyOf(visit.startsAt) > todayKey()) {
      throw refuse(
        'This appointment is still to come. You can complete it on the day of the visit.',
      );
    }
    // acceptedAt stays: the patient remains their patient.
    await tx.appointment.update({ where: { id }, data: { status } });
    const label = status === 'NO_SHOW' ? 'marked as no-show' : word;
    const name = visit.patient.user.name;
    await new Events()
      .audit(
        AUDIT_KIND[status],
        `${doctor.name}: appointment with ${name} ${label}.`,
        doctor.id,
        visit.patientId,
      )
      .activity(doctor.id, 'APPOINTMENT', `Appointment ${label}`, `for ${name}`)
      .notice(
        visit.patientId,
        'APPOINTMENT',
        `Your appointment with ${doctor.name} for ${formatMoment(visit.startsAt)} was ${label}.`,
      )
      .save(tx);
  });
}

const NOT_FREE = 'That time is no longer available. Choose another slot.';

/** Checks that the doctor can place a visit on this time. */
async function freeTime(
  tx: Transaction,
  doctorId: string,
  patientId: string,
  date: string,
  time: string,
  exceptId?: string,
) {
  await lockDoctor(tx, doctorId);
  const doctor = await doctorWithHours(tx, doctorId);
  if (!doctor) throw missing('This account no longer exists.');
  const closed = closedReason(doctor, date);
  if (closed) throw refuse(closed);
  const times = visitTimes(date, time);
  if (
    !isSlot(doctor, date, time) ||
    (await slotIsTaken(tx, doctorId, times.startsAt, times.endsAt, exceptId))
  ) {
    throw refuse(NOT_FREE);
  }
  const busy = await tx.appointment.count({
    where: {
      patientId,
      status: { in: ['REQUESTED', 'CONFIRMED'] },
      startsAt: { lt: times.endsAt },
      endsAt: { gt: times.startsAt },
      ...(exceptId && { id: { not: exceptId } }),
    },
  });
  if (busy) throw refuse(PATIENT_BUSY);
  return { ...times, fee: doctor.fee };
}

/** A visit the doctor plans for someone who is already their patient. */
export function bookForPatient(
  database: Database,
  doctor: CurrentUser,
  booking: { patientId: string; date: string; time: string; type: VisitType; reason: string },
): Promise<void> {
  const { patientId, date, time, type, reason } = booking;
  return explained(NOT_FREE, PATIENT_BUSY, () =>
    inTransaction(database, async (tx) => {
      await lockPatient(tx, patientId);
      if (!(await isAssociated(tx, doctor.id, patientId))) {
        throw refuse('Choose one of your patients.');
      }
      const free = await freeTime(tx, doctor.id, patientId, date, time);
      const now = new Date();
      const visit = await tx.appointment.create({
        data: {
          ...free,
          patientId,
          doctorId: doctor.id,
          type,
          reason,
          status: 'CONFIRMED',
          createdAt: now,
          acceptedAt: now,
        },
        include: { patient: { select: { user: { select: { name: true } } } } },
      });
      const patient = { id: patientId, name: visit.patient.user.name };
      await confirmedEvents(
        doctor,
        patient,
        visit.startsAt,
        'booked',
        'was booked by the doctor',
        false,
      ).save(tx);
    }),
  );
}

/** Moves an open or confirmed visit. Choosing a new time for a request also accepts it. */
export function reschedule(
  database: Database,
  doctor: CurrentUser,
  id: string,
  { date, time }: { date: string; time: string },
): Promise<void> {
  return explained(NOT_FREE, PATIENT_BUSY, () =>
    inTransaction(database, async (tx) => {
      const visit = await ownVisit(tx, doctor.id, id);
      if (!['REQUESTED', 'CONFIRMED'].includes(statusOf(visit))) {
        throw refuse('This appointment can no longer be moved.');
      }
      const { startsAt, endsAt } = await freeTime(tx, doctor.id, visit.patientId, date, time, id);
      const isNew = !(await isAssociated(tx, doctor.id, visit.patientId));
      await tx.appointment.update({
        where: { id },
        data: { ...accepted(visit), startsAt, endsAt },
      });
      const patient = { id: visit.patientId, name: visit.patient.user.name };
      await confirmedEvents(
        doctor,
        patient,
        startsAt,
        'rescheduled',
        'was given this new time by the doctor',
        isNew,
      ).save(tx);
    }),
  );
}
