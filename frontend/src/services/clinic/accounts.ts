import type { Account, ClinicDoctor, ClinicState } from '../../types/clinic';

export const accountOf = (state: ClinicState, id: string): Account | undefined =>
  state.accounts.find((item) => item.id === id);

/** Verified by an Admin and not suspended: patients can find and book this doctor. */
export const isDoctorListed = (state: ClinicState, doctor: ClinicDoctor): boolean =>
  doctor.verification === 'Verified' && accountOf(state, doctor.id)?.status === 'Active';
