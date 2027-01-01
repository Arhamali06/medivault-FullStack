import { useState } from 'react';

/**
 * A form that starts with the saved values. When those change, such as in another tab, it takes
 * them over but keeps every field the person has edited and not saved yet.
 */
export function useDraft<T extends Record<string, string>>(saved: T) {
  const [draft, setDraft] = useState(saved);
  const [base, setBase] = useState(saved);
  const keys = Object.keys(saved) as (keyof T)[];
  if (keys.some((key) => saved[key] !== base[key])) {
    setBase(saved);
    setDraft(
      keys.reduce(
        (next, key) => (draft[key] === base[key] ? { ...next, [key]: saved[key] } : next),
        draft,
      ),
    );
  }
  return {
    draft,
    /** The fields that differ from what is saved. */
    changed: keys.filter((key) => draft[key] !== saved[key]),
    edit: (changes: Partial<T>) => setDraft((current) => ({ ...current, ...changes })),
  };
}
