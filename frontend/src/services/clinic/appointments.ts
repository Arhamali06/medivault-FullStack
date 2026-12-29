import type { VisitType } from '../../types/clinic';
import { act } from './clinicStore';

/** Everything that can happen to an appointment. Each resolves to an error message or null. */

const VISITS = '/doctor/appointments';

export const requestAppointment = (request: {
  doctorId: string;
  date: string;
  time: string;
  reason: string;
}) => act('/patient/appointments', { body: request });

export const cancelByPatient = (id: string) => act(`/patient/appointments/${id}/cancel`);

export const acceptAppointment = (id: string) => act(`${VISITS}/${id}/accept`);

export const setAppointmentStatus = (
  id: string,
  status: 'Rejected' | 'Cancelled' | 'Completed' | 'No-show',
) => act(`${VISITS}/${id}/status`, { body: { status } });

export interface Booking {
  patientId: string;
  date: string;
  time: string;
  type: VisitType;
  reason: string;
}
export const bookForPatient = (booking: Booking) => act(VISITS, { body: booking });

export const rescheduleAppointment = (id: string, date: string, time: string) =>
  act(`${VISITS}/${id}/reschedule`, { body: { date, time } });
