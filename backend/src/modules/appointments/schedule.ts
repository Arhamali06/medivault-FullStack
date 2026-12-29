import type { Appointment, Doctor, WorkingHours } from '../../generated/prisma/client.ts';
import type { Transaction } from '../../lib/transaction.ts';
import {
  VISIT_MINUTES,
  dayKey,
  formatTime,
  parseTime,
  todayKey,
  visitTimes,
  weekdayOf,
} from '../../lib/time.ts';

const DAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];

export type DoctorWithHours = Doctor & { workingHours: WorkingHours[] };

/** The schedule in the form the front end shows and edits. */
export function availabilityOf(doctor: DoctorWithHours) {
  return {
    week: DAYS.map((day, weekday) => {
      const blocks = doctor.workingHours
        .filter((item) => item.weekday === weekday)
        .sort((a, b) => a.fromMinute - b.fromMinute);
      return {
        day,
        enabled: blocks.some((item) => item.enabled),
        slots: blocks.map(({ fromMinute, toMinute }) => ({ from: fromMinute, to: toMinute })),
      };
    }),
    unavailableOn: dayKey(doctor.unavailableOn),
    message: doctor.unavailableMessage,
    vacation: {
      enabled: doctor.vacationEnabled,
      from: dayKey(doctor.vacationFrom),
      to: dayKey(doctor.vacationTo),
    },
  };
}

/** Why the doctor does not work on a day, or null. */
export function closedReason(doctor: DoctorWithHours, date: string): string | null {
  if (date < todayKey()) return 'Choose today or a later date.';
  if (date === dayKey(doctor.unavailableOn)) return 'You are marked as unavailable on this day.';
  if (
    doctor.vacationEnabled &&
    date >= dayKey(doctor.vacationFrom) &&
    date <= dayKey(doctor.vacationTo)
  ) {
    return 'Vacation mode covers this day.';
  }
  const weekday = weekdayOf(date);
  return doctor.workingHours.some((item) => item.enabled && item.weekday === weekday)
    ? null
    : `${DAYS[weekday]} is an off day in your schedule.`;
}

/** True when the time is one of the 30-minute slots of the doctor on that day, and not in the past. */
export function isSlot(doctor: DoctorWithHours, date: string, time: string): boolean {
  if (closedReason(doctor, date) || visitTimes(date, time).startsAt <= new Date()) return false;
  const weekday = weekdayOf(date);
  const at = parseTime(time);
  if (formatTime(at) !== time) return false;
  return doctor.workingHours.some(
    ({ enabled, weekday: day, fromMinute, toMinute }) =>
      enabled &&
      day === weekday &&
      at >= fromMinute &&
      at + VISIT_MINUTES <= toMinute &&
      (at - fromMinute) % VISIT_MINUTES === 0,
  );
}

export type ShownStatus = Appointment['status'] | 'EXPIRED';

/** A confirmed visit is completed once its time has passed; an unanswered request expires. */
export function statusOf(visit: Pick<Appointment, 'status' | 'startsAt' | 'endsAt'>): ShownStatus {
  const now = new Date();
  if (visit.status === 'CONFIRMED' && visit.endsAt <= now) return 'COMPLETED';
  if (visit.status === 'REQUESTED' && visit.startsAt <= now) return 'EXPIRED';
  return visit.status;
}

/** Statuses that keep a time occupied; the database enforces the same ones. */
export const HOLDS_SLOT = ['REQUESTED', 'CONFIRMED', 'COMPLETED'] as const;

/** A doctor may work with a patient after accepting at least one of their appointments. */
export const isAssociated = async (
  tx: Transaction,
  doctorId: string,
  patientId: string,
): Promise<boolean> =>
  (await tx.appointment.count({
    where: { doctorId, patientId, acceptedAt: { not: null } },
    take: 1,
  })) > 0;
