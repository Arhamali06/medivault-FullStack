import type { InputHTMLAttributes, ReactNode } from 'react';
import FieldShell from './FieldShell';
import Icon, { type IconName } from './Icon';
import { cx } from '../../../utils/classNames';

export interface TextFieldProps extends InputHTMLAttributes<HTMLInputElement> {
  id: string;
  label: ReactNode;
  icon?: IconName;
  error?: string;
  /** Turns the icon into a tick. */
  valid?: boolean;
  trailing?: ReactNode;
}

export default function TextField({ id, label, icon, error, valid, trailing, required, className, ...input }: TextFieldProps) {
  return (
    <FieldShell id={id} label={label} required={required} error={error} className={className}>
      <div className={cx('field__control', error && 'is-invalid', Boolean(trailing) && 'has-trailing', !icon && 'no-icon', valid && 'is-valid')}>
        {icon && <span className="field__icon"><Icon key={valid ? 'ok' : 'plain'} name={valid ? 'check' : icon} size={20} /></span>}
        <input
          id={id} className="field__input" aria-required={required} aria-invalid={error ? true : undefined}
          aria-describedby={error ? `${id}-error` : undefined} {...input}
        />
        {trailing}
      </div>
    </FieldShell>
  );
}
