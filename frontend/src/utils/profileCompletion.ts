import type { PatientProfile } from '../types/patient';

/** In the order in which they matter most to a doctor. */
const DETAILS: [keyof PatientProfile, string][] = [
  ['fullName', 'name'],
  ['email', 'email address'],
  ['phone', 'phone number'],
  ['dateOfBirth', 'date of birth'],
  ['gender', 'gender'],
  ['bloodGroup', 'blood group'],
  ['address', 'address'],
];

/** How much of the profile is filled in, and what is not. */
export function profileCompletion(profile: PatientProfile): { percent: number; missing: string[] } {
  const missing = DETAILS.filter(([key]) => !profile[key]).map(([, label]) => label);
  const filled = DETAILS.length - missing.length;
  return { percent: Math.round((filled / DETAILS.length) * 100), missing };
}

/** "phone number, gender and address" */
export const listOf = (words: string[]): string =>
  words.length < 2 ? words.join('') : `${words.slice(0, -1).join(', ')} and ${words[words.length - 1]}`;
