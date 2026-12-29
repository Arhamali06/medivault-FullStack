import type { User } from '../../../frontend/src/types/auth.ts';
import { ADMIN_ID } from '../../../frontend/src/config/roles.ts';

/**
 * Sign-ins of the sample clinic. Everybody can read these passwords, so they are only for testing.
 * The administrator gets the password from SEED_ADMIN_PASSWORD instead.
 */
export const MOCK_PATIENT_ACCOUNT = {
  email: 'patient@medivault.com',
  password: 'Patient@123',
  user: {
    id: 'mock-patient-001',
    profileId: 'pat-arham',
    role: 'patient',
    status: 'active',
    fullName: 'Arham Ali', // matches the dashboard's default profile name
    email: 'patient@medivault.com',
    phone: '+92 300 0000000',
    createdAt: '2026-01-01T00:00:00.000Z',
  } satisfies User,
} as const;

export const MOCK_DOCTOR_ACCOUNT = {
  email: 'doctor@medivault.com',
  password: 'Doctor@123',
  user: {
    id: 'mock-doctor-001',
    profileId: 'doc-7',
    role: 'doctor',
    status: 'active',
    fullName: 'Dr. Ahmed Khan', // matches the doctor dashboard's default profile name
    email: 'doctor@medivault.com',
    phone: '+92 300 1234567',
    createdAt: '2026-01-01T00:00:00.000Z',
  } satisfies User,
} as const;

/** Second accounts, to see that patients and doctors only get their own data. */
export const MOCK_SECOND_PATIENT_ACCOUNT = {
  email: 'patient2@medivault.com',
  password: 'Patient@123',
  user: {
    id: 'mock-patient-002',
    profileId: 'pat-124',
    role: 'patient',
    status: 'active',
    fullName: 'Ayesha Khan',
    email: 'patient2@medivault.com',
    phone: '+92 300 0000001',
    createdAt: '2026-01-01T00:00:00.000Z',
  } satisfies User,
} as const;

export const MOCK_SECOND_DOCTOR_ACCOUNT = {
  email: 'doctor2@medivault.com',
  password: 'Doctor@123',
  user: {
    id: 'mock-doctor-002',
    profileId: 'doc-2',
    role: 'doctor',
    status: 'active',
    fullName: 'Dr. Sana Khan',
    email: 'doctor2@medivault.com',
    phone: '+92 300 2100102',
    createdAt: '2026-01-01T00:00:00.000Z',
  } satisfies User,
} as const;

/** The only administrator. It is created here: there is no sign-up for this role. */
export const MOCK_ADMIN_ACCOUNT = {
  email: 'admin@medivault.com',
  password: '', // see above
  user: {
    id: 'mock-admin-001',
    profileId: ADMIN_ID,
    role: 'admin',
    status: 'active',
    fullName: 'Super Admin',
    email: 'admin@medivault.com',
    phone: '+92 300 0000009',
    createdAt: '2026-01-01T00:00:00.000Z',
  } satisfies User,
} as const;

/** Every account that can sign in. */
export const MOCK_ACCOUNTS = [
  MOCK_PATIENT_ACCOUNT,
  MOCK_DOCTOR_ACCOUNT,
  MOCK_SECOND_PATIENT_ACCOUNT,
  MOCK_SECOND_DOCTOR_ACCOUNT,
  MOCK_ADMIN_ACCOUNT,
] as const;
