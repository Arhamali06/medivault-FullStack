/** Choices for the professional details in Account Settings. */
export const SPECIALIZATION_OPTIONS = [
  'Cardiologist',
  'Dermatologist',
  'Endocrinologist',
  'General Physician',
  'Gynecologist',
  'Neurologist',
  'Orthopedic',
  'Pediatrician',
  'Psychiatrist',
];
export const MAX_EXPERIENCE = 60;

export const experienceProblem = (value: string): string | undefined =>
  /^\d{1,2}$/.test(value.trim()) && Number(value) <= MAX_EXPERIENCE
    ? undefined
    : `Enter the years of experience as a whole number from 0 to ${MAX_EXPERIENCE}`;

export const MAX_FEE = 100_000;

/** An empty fee is allowed: patients then see that it is not listed. */
export const feeProblem = (value: string): string | undefined => {
  const clean = value.trim();
  return !clean || (/^\d{1,6}$/.test(clean) && Number(clean) >= 1 && Number(clean) <= MAX_FEE)
    ? undefined
    : `Enter the fee as a whole number from 1 to ${MAX_FEE.toLocaleString()}, or leave it empty`;
};

/** Dropdown options, including a saved value that is not in the list. */
export const toOptions = (values: string[], current: string) =>
  (values.includes(current) ? values : [current, ...values]).map((value) => ({
    label: value,
    value,
  }));
