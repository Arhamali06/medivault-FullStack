import type { ReactNode, SelectHTMLAttributes } from 'react';
import FieldShell from './FieldShell';
import Icon, { type IconName } from './Icon';
import { cx } from '../../../utils/classNames';

interface SelectFieldProps extends SelectHTMLAttributes<HTMLSelectElement> {
  id: string;
  label: ReactNode;
  icon: IconName;
  placeholder: string;
  options: readonly string[];
  error?: string;
  valid?: boolean;
}

export default function SelectField({ id, label, icon, placeholder, options, error, valid, required, className, value, ...select }: SelectFieldProps) {
  return (
    <FieldShell id={id} label={label} required={required} error={error} className={className}>
      <div className={cx('field__control', error && 'is-invalid', 'has-trailing', valid && 'is-valid')}>
        <span className="field__icon"><Icon key={valid ? 'ok' : 'plain'} name={valid ? 'check' : icon} size={20} /></span>
        <select
          id={id} value={value} className={cx('field__input', 'field__select', !value && 'is-placeholder')}
          aria-required={required} aria-invalid={error ? true : undefined}
          aria-describedby={error ? `${id}-error` : undefined} {...select}
        >
          <option value="" disabled>{placeholder}</option>
          {options.map((o) => <option key={o} value={o}>{o}</option>)}
        </select>
        <Icon name="chevron" size={20} className="field__chevron" />
      </div>
    </FieldShell>
  );
}
