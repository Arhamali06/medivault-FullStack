import type { AdminPreferences } from '../types/admin';
import type { DoctorPreferences } from '../types/doctor';
import type { PatientPreferences } from '../types/patient';

/** Settings of somebody who has not changed any. */

export const PATIENT_PREFERENCES: PatientPreferences = {
  appointmentReminders: true,
  accessActivity: true,
  assistantAccess: true,
  emergencyName: '',
  emergencyPhone: '',
};

export const DOCTOR_PREFERENCES: DoctorPreferences = {
  appointmentReminders: true,
  recordAlerts: true,
  assistantNotifications: false,
  assistantUsesRecords: true,
};

export const ROWS_PER_PAGE = [10, 20, 50];
export const ADMIN_PREFERENCES: AdminPreferences = {
  verificationAlerts: true,
  userAlerts: true,
  securityAlerts: true,
  platformUpdates: true,
  autoSignOut: false,
  compactMenu: false,
  rowsPerPage: 10,
};

/** The saved settings, with the defaults for whatever is not saved yet. */
export function withDefaults<T extends object>(saved: Record<string, unknown>, defaults: T): T {
  const result = { ...defaults };
  (Object.keys(defaults) as (keyof T & string)[]).forEach((key) => {
    if (typeof saved[key] === typeof defaults[key]) result[key] = saved[key] as T[typeof key];
  });
  return result;
}
