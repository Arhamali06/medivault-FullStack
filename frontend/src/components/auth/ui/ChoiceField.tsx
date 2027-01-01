import type { ChangeEvent } from 'react';
import { cx } from '../../../utils/classNames';

interface ChoiceFieldProps {
  id: string;
  name: string;
  label: string;
  value: string;
  options: readonly string[];
  /** Adds an answer for "nothing chosen", for optional questions. */
  noneLabel?: string;
  required?: boolean;
  error?: string;
  valid?: boolean;
  className?: string;
  onChange: (e: ChangeEvent<HTMLInputElement>) => void;
  onBlur?: () => void;
}

/** A question with few answers, shown as buttons instead of a list. */
export default function ChoiceField({ id, name, label, value, options, noneLabel, required, error, className, onChange }: ChoiceFieldProps) {
  const answers = [...options.map((option) => ({ value: option, text: option })), ...(noneLabel ? [{ value: '', text: noneLabel }] : [])];
  return (
    <div
      id={id} className={cx('field', 'choice', error && 'is-invalid', className)} role="radiogroup" tabIndex={-1} aria-labelledby={`${id}-label`}
      aria-required={required} aria-invalid={error ? true : undefined} aria-describedby={error ? `${id}-error` : undefined}
    >
      <span id={`${id}-label`} className="field__label">{label}{required && <span className="field__req" aria-hidden="true">*</span>}</span>
      <div className="choice__row">
        {answers.map((answer) => (
          <label key={answer.text} className="choice__item">
            <input type="radio" name={name} value={answer.value} checked={value === answer.value} onChange={onChange} />
            <span>{answer.text}</span>
          </label>
        ))}
      </div>
      {error && <p id={`${id}-error`} className="field__error">{error}</p>}
    </div>
  );
}
