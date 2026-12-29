import type { Availability, CareNote, DoctorDetails, HistoryKind } from '../../types/clinic';
import type { AdminProfile } from '../../types/admin';
import type { PatientProfile } from '../../types/patient';
import { act } from './clinicStore';

/** Changes people make to their own profile, history and notes. */

/** The server only accepts the fields that belong to the role of the signed-in person. */
export const saveProfile = (
  changes: Partial<DoctorDetails> | Partial<AdminProfile> | Omit<PatientProfile, 'fullName'>,
) => act('/account/profile', { method: 'PATCH', body: changes });

/** Marks one notification as read, or all of them. */
export const markNoticesRead = (id?: string) =>
  act('/account/notifications', {
    body: { read: true, id },
    show: (clinic) => ({
      ...clinic,
      notices: clinic.notices.map((item) =>
        !id || item.id === id ? { ...item, read: true } : item,
      ),
    }),
  });

/* ---- Patients ---- */

export const setDoctorSaved = (patientId: string, doctorId: string, saved: boolean) =>
  act(`/patient/saved-doctors/${doctorId}`, {
    method: saved ? 'PUT' : 'DELETE',
    show: (clinic) => ({
      ...clinic,
      patients: clinic.patients.map((patient) => {
        if (patient.id !== patientId) return patient;
        const others = patient.savedDoctorIds.filter((id) => id !== doctorId);
        return { ...patient, savedDoctorIds: saved ? [...others, doctorId] : others };
      }),
    }),
  });

export type HistoryDraft = { kind: HistoryKind; title: string; detail: string };

/** Adds an entry, or changes the one with `id`. A change removes the mark of a doctor. */
export const saveHistoryEntry = (draft: HistoryDraft, id?: string) =>
  id
    ? act(`/patient/history/${id}`, { method: 'PUT', body: draft })
    : act('/patient/history', { body: draft });

export const removeHistoryEntry = (id: string) =>
  act(`/patient/history/${id}`, { method: 'DELETE' });

/* ---- Doctors ---- */

export const saveSchedule = (schedule: Availability) =>
  act('/doctor/schedule', { method: 'PUT', body: schedule });

/** A doctor's own notes about one of their patients. */
export const saveCareNote = (
  patientId: string,
  changes: Partial<Pick<CareNote, 'status' | 'conditions'>>,
) => act(`/doctor/care-notes/${patientId}`, { method: 'PUT', body: changes });
