import type { UseForm } from '../hooks/useForm';

/** How much of these fields is done, from 0 to 1. Empty optional fields do not count. */
export function formProgress<T extends object>(
  form: Pick<UseForm<T>, 'values' | 'errors'>,
  fields: Extract<keyof T, string>[],
): number {
  const filled = (name: keyof T) => Boolean(form.values[name]);
  const counted = fields.filter((name) => filled(name) || form.errors[name]);
  if (!counted.length) return 1;
  return counted.filter((name) => filled(name) && !form.errors[name]).length / counted.length;
}
