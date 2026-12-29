import type * as Enums from '../generated/prisma/enums.ts';

/** The words the front end uses for the fixed values in the database. */

type Labels<T extends string> = Readonly<Record<T, string>>;

/** The database value behind a word, or null for a word that does not exist. */
export const valueOf = <T extends string>(labels: Labels<T>, word: string): T | null =>
  (Object.keys(labels) as T[]).find((value) => labels[value] === word) ?? null;

export const VERIFICATION: Labels<Enums.DoctorVerification> = {
  PENDING: 'Pending',
  VERIFIED: 'Verified',
  REJECTED: 'Rejected',
};
export const STAGE: Labels<Enums.ApplicationStage> = {
  NEW: 'New',
  UNDER_REVIEW: 'Under Review',
  CHANGES_REQUESTED: 'Changes Requested',
};
export const DOCUMENT_KIND: Labels<Enums.DocumentKind> = {
  CNIC_FRONT: 'CNIC front',
  CNIC_BACK: 'CNIC back',
  MEDICAL_LICENSE: 'Medical license',
  DEGREE_CERTIFICATE: 'Degree certificate',
  SPECIALIZATION_CERTIFICATE: 'Specialization certificate',
  EXPERIENCE_LETTER: 'Experience letter',
};
export const REVIEW_CHECK: Labels<Enums.ReviewCheck> = {
  IDENTITY: 'identity',
  LICENSE: 'license',
  DEGREE: 'degree',
  REGISTER: 'register',
};
export const VISIT_TYPE: Labels<Enums.VisitType> = {
  CONSULTATION: 'Consultation',
  FOLLOW_UP: 'Follow-up',
  ROUTINE_CHECKUP: 'Routine Checkup',
  LAB_RESULTS_REVIEW: 'Lab Results Review',
};
export const VISIT_STATUS: Labels<Enums.AppointmentStatus> = {
  REQUESTED: 'Requested',
  CONFIRMED: 'Confirmed',
  REJECTED: 'Rejected',
  CANCELLED: 'Cancelled',
  COMPLETED: 'Completed',
  NO_SHOW: 'No-show',
};
export const CATEGORY: Labels<Enums.RecordCategory> = {
  BLOOD_TESTS: 'Blood Tests',
  PRESCRIPTIONS: 'Prescriptions',
  REPORTS: 'Reports',
  DISCHARGE_SUMMARIES: 'Discharge Summaries',
  OTHER: 'Other',
};
export const RECORD_STATUS: Labels<Enums.ProcessingStatus> = {
  NOT_PROCESSED: 'Not Processed',
  PROCESSING: 'Processing',
  PROCESSED: 'Processed',
  FAILED: 'Failed',
};
export const HISTORY_KIND: Labels<Enums.HistoryKind> = {
  DIAGNOSIS: 'diagnosis',
  ALLERGY: 'allergy',
  CURRENT_MEDICATION: 'current-medication',
  PAST_MEDICATION: 'past-medication',
};
export const CARE_STATE: Labels<Enums.CareState> = {
  ACTIVE: 'Active',
  FOLLOW_UP: 'Follow-up',
  INACTIVE: 'Inactive',
};
export const PERMISSION: Labels<Enums.SharePermission> = {
  VIEW_ONLY: 'View Only',
  VIEW_AND_DOWNLOAD: 'View and Download',
};
export const REQUEST_STATUS: Labels<Enums.RecordRequestStatus> = {
  PENDING: 'Pending',
  SHARED: 'Shared',
  DECLINED: 'Declined',
  CANCELLED: 'Cancelled',
};

/** APPOINTMENT_REQUESTED -> "appointment-requested" (audit log, topics and activity). */
export const slug = (value: string): string => value.toLowerCase().replaceAll('_', '-');

/** What stands for the medical history in a list of shared records. */
export const MEDICAL_HISTORY = 'medical-history';
/** What stands for the medical history in a doctor's request. */
export const HISTORY_CATEGORY = 'Medical History';
