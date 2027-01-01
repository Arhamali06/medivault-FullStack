import type { InputHTMLAttributes } from 'react';
import { cx } from '../../../utils/classNames';

interface CodeFieldProps extends InputHTMLAttributes<HTMLInputElement> {
  id: string;
  value: string;
  error?: string;
  valid?: boolean;
}

const LENGTH = 6;

/** Six boxes drawn under one real input, so pasting and filling in from the email app keep working. */
export default function CodeField({ id, value, error, valid: _valid, ...input }: CodeFieldProps) {
  return (
    <div className="field code">
      <label htmlFor={id} className="field__label">Verification code</label>
      <div className={cx('code__boxes', error && 'is-invalid')}>
        <input
          id={id} className="code__input" value={value} inputMode="numeric" autoComplete="one-time-code" maxLength={LENGTH + 4} aria-required="true"
          aria-invalid={error ? true : undefined} aria-describedby={error ? `${id}-error` : undefined} {...input}
        />
        {Array.from({ length: LENGTH }, (_, i) => (
          <span key={i} aria-hidden="true" className={cx(value[i] && 'is-filled', i === Math.min(value.length, LENGTH - 1) && 'is-next')}>{value[i] ?? ''}</span>
        ))}
      </div>
      {error && <p id={`${id}-error`} className="field__error">{error}</p>}
    </div>
  );
}
