import { z } from 'zod';
import { invalid } from './httpError.ts';
import { dateKeyFromToday, isDateKey, todayKey } from './time.ts';

/** Rules for single fields: the same ones the forms use, because a form can be skipped. */

export const text = (label: string, max: number) =>
  z.string(`${label} is required`).trim().max(max, `${label} is too long`);
export const requiredText = (label: string, max = 200) =>
  text(label, max).min(1, `${label} is required`);

export const id = z.string().min(1).max(100);
export const email = requiredText('Email address')
  .toLowerCase()
  .regex(/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/, 'Enter a valid email address');
export const fullName = requiredText('Full name', 100)
  .min(2, 'Full name must be at least 2 characters')
  .regex(/^[\p{L}][\p{L}\s.'-]*$/u, 'Full name can only contain letters and spaces');
/** A Pakistani mobile number, always saved as +92 315 1234567 however it was typed. */
export const phone = requiredText('Phone number', 30)
  .transform((value) =>
    value.replace(/[\s()-]/g, '').replace(/^(?:\+92|0092|92|0)?(3\d{2})(\d{7})$/, '+92 $1 $2'),
  )
  .refine(
    (value) => /^\+92 3\d{2} \d{7}$/.test(value),
    'Enter a mobile number such as +92 315 1234567',
  );
export const password = z
  .string('Password is required')
  .min(8, 'Password must be at least 8 characters')
  .max(128, 'Password is too long')
  .refine(
    (value) => /[A-Za-z]/.test(value) && /\d/.test(value),
    'Use at least one letter and one number',
  );
export const dateKey = (label: string) =>
  z.string(`${label} is required`).refine(isDateKey, `${label} is not a valid date`);
export const dateOfBirth = dateKey('Date of birth')
  .refine((key) => key <= todayKey(), 'Date of birth cannot be in the future')
  .refine((key) => key > dateKeyFromToday(-120 * 365.25), 'Enter a valid date of birth');
export const GENDERS = ['Female', 'Male', 'Other', 'Prefer not to say'];
export const gender = z.string().refine((value) => GENDERS.includes(value), 'Gender is required');
export const bloodGroup = z
  .string()
  .refine((value) => /^((A|B|AB|O)[+-])?$/.test(value), 'Choose a valid blood group');
/** A small picture the browser has already resized; '' = none. */
export const photo = z
  .string()
  .max(200_000, 'The photo is too large')
  .regex(/^(data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/]+=*)?$/, 'This photo cannot be read');

/** Reads the input of a request, or refuses it with the first problem and one message per field. */
export function parse<T extends z.ZodType>(schema: T, input: unknown): z.infer<T> {
  const result = schema.safeParse(input);
  if (result.success) return result.data;
  const fields: Record<string, string> = {};
  for (const { path, message } of result.error.issues) fields[path.join('.')] ??= message;
  throw invalid(Object.values(fields)[0] ?? 'The request is not valid.', fields);
}
