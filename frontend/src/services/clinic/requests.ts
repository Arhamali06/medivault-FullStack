import { CATEGORIES } from '../../data/patientData';
import { act } from './clinicStore';

/**
 * A doctor can ask a patient for records. A request never gives access and never tells the doctor
 * which records exist: only the patient's own share lets the doctor open something.
 */

export const MAX_REQUEST_TEXT = 300;
export const HISTORY_CATEGORY = 'Medical History';
/** What a doctor can ask for. */
export const REQUEST_CATEGORIES: readonly string[] = [...CATEGORIES, HISTORY_CATEGORY];
export const REQUEST_CLOSED = 'This request is no longer open.';

export interface RequestDraft {
  patientId: string;
  /** Kinds of records; the doctor cannot name a record of the patient. */
  categories: string[];
  detail: string;
  reason: string;
  /** Upcoming appointment the records are needed for; '' = none in particular. */
  appointmentId: string;
}

export const askForRecords = (draft: RequestDraft) =>
  act('/doctor/record-requests', { body: draft });

/** The doctor takes a request back. */
export const cancelRecordRequest = (id: string) => act(`/doctor/record-requests/${id}/cancel`);

/** Declining does not touch the appointment. */
export const declineRecordRequest = (id: string, message: string) =>
  act(`/patient/record-requests/${id}/decline`, { body: { message } });
