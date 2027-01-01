import { useState, type FormEvent } from 'react';

/**
 * Sends a form once at a time. `send` returns why it did not work, or null when it did; then it
 * has closed the dialog itself.
 */
export function useSend(send: () => Promise<string | null> | string | null) {
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (busy) return;
    setBusy(true);
    try {
      setError((await send()) ?? '');
    } finally {
      setBusy(false);
    }
  };
  return { error, busy, submit, clearError: () => setError('') };
}
