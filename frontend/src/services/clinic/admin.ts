import { CHECKS, missingDocuments } from '../../config/doctorDocuments';
import type {
  AccountState,
  CheckId,
  ClinicDoctor,
  DoctorApplication,
  DocumentKind,
} from '../../types/clinic';
import { todayKey } from '../../utils/dates';
import * as rule from '../../utils/validation/rules';
import { previewFile } from '../api';
import { act, change, getClinic } from './clinicStore';

/**
 * Everything the Admin can change: accounts, contact details and the verification of doctors. There
 * is nothing here for medical records, history or notes, and the server has no such route either.
 * Functions resolve to an error message or null.
 */

export const MAX_REJECTION_REASON = 300;

/* ---- Accounts ---- */

/** Suspends or reactivates accounts, and tells how many really changed. Nothing is deleted. */
export async function setAccountStatus(
  ids: string[],
  status: AccountState,
): Promise<{ count: number; error: string | null }> {
  const { data, error } = await change<{ count: number }>('/admin/accounts/status', {
    body: { ids, status },
  });
  return { count: data?.count ?? 0, error };
}

export interface UserDetails {
  name: string;
  email: string;
  phone: string;
  address: string;
}

/** Contact details only. What a doctor practises is part of the verification, not of this form. */
export async function editUser(id: string, details: UserDetails): Promise<string | null> {
  const problem =
    rule.fullName(details.name) ?? rule.email(details.email) ?? rule.phone(details.phone);
  const body = { ...details, phone: rule.cleanPhone(details.phone) };
  return problem ?? act(`/admin/accounts/${id}`, { method: 'PATCH', body });
}

/* ---- Doctor verification ---- */

const decide = (doctorId: string, action: string, body?: object) =>
  act(`/admin/applications/${doctorId}/${action}`, { body });

/** Opening a new application moves it to "Under Review". */
export async function startReview(doctorId: string): Promise<void> {
  const { applications } = getClinic();
  if (applications.some((item) => item.id === doctorId && item.stage === 'New')) {
    await decide(doctorId, 'start');
  }
}

export const isLicenseExpired = ({ details }: DoctorApplication): boolean =>
  Boolean(details.licenseExpiry) && details.licenseExpiry < todayKey();

/** Why this doctor cannot be approved yet, or null. The server checks the same again. */
export function approvalProblem(
  { specialty }: Pick<ClinicDoctor, 'specialty'>,
  application: DoctorApplication,
): string | null {
  const missing = missingDocuments(specialty, application);
  if (missing.length) return `Still missing: ${missing.join(', ')}.`;
  if (isLicenseExpired(application)) return 'The license has expired. Ask for a renewed one.';
  return CHECKS.every(({ id }) => application.checks.includes(id))
    ? null
    : 'Confirm every point of the checklist first.';
}

export const setCheck = (doctorId: string, check: CheckId, on: boolean) =>
  act(`/admin/applications/${doctorId}/check`, {
    body: { check, on },
    show: (clinic) => ({
      ...clinic,
      applications: clinic.applications.map((item) => {
        if (item.id !== doctorId) return item;
        const others = item.checks.filter((id) => id !== check);
        return { ...item, checks: on ? [...others, check] : others };
      }),
    }),
  });

export const approveDoctor = (doctorId: string) => decide(doctorId, 'approve');
export const rejectDoctor = (doctorId: string, reason: string) =>
  decide(doctorId, 'reject', { reason });
/** Puts a rejected application back in the list of pending ones. */
export const reopenApplication = (doctorId: string) => decide(doctorId, 'reopen');

/** Sends the application back to the doctor, who then hands in these documents again. */
export async function requestChanges(
  doctorId: string,
  documents: DocumentKind[],
  reason: string,
): Promise<string | null> {
  if (!documents.length) return 'Choose at least one document.';
  return decide(doctorId, 'request-changes', { documents, reason });
}

/** The file of an application document. */
export const loadApplicationFile = (fileId: string) =>
  previewFile(`/admin/applications/documents/${fileId}/file`);

/* ---- Notifications ---- */

export const markAdminNotices = (read: boolean, id?: string) =>
  act('/account/notifications', {
    body: { read, id },
    show: (clinic) => ({
      ...clinic,
      adminNotices: clinic.adminNotices.map((item) =>
        !id || item.id === id ? { ...item, read } : item,
      ),
    }),
  });

export const clearAdminNotices = (ids: string[]) =>
  act('/account/notifications/delete', { body: { ids } });
