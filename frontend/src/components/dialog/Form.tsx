import type { ReactNode } from 'react';
import { Icon } from '../patient/icons/Icon';
import type { IconName } from '../patient/icons/iconNames';

interface FieldProps {
  label: string;
  optional?: boolean;
  /** Help below the field. */
  hint?: ReactNode;
  /** Characters used and allowed, for long texts. */
  count?: [used: number, allowed: number];
  /** For several controls below one label, such as tiles or a dropdown with its own name. */
  group?: boolean;
  children: ReactNode;
}

/** A label with its control. */
export function Field({ label, optional, hint, count, group, children }: FieldProps) {
  const content = (
    <>
      <span className="m-label">
        {label}
        {optional && <i>Optional</i>}
        {count && (
          <i className="m-count" aria-hidden="true">
            {count[0]}/{count[1]}
          </i>
        )}
      </span>
      {children}
      {hint && <small>{hint}</small>}
    </>
  );
  return group ? (
    <div className="m-field" role="group" aria-label={label}>
      {content}
    </div>
  ) : (
    <label className="m-field">{content}</label>
  );
}

interface PickProps {
  type?: 'checkbox' | 'radio';
  name?: string;
  checked: boolean;
  disabled?: boolean;
  icon?: IconName;
  /** Type of record, which gives the mark its color. */
  kind?: string;
  title: ReactNode;
  text?: ReactNode;
  onChange: (checked: boolean) => void;
}

/** A tile to tick, or to choose from a few. */
export function Pick({
  type = 'checkbox',
  name,
  checked,
  disabled,
  icon,
  kind,
  title,
  text,
  onChange,
}: PickProps) {
  return (
    <label className={`pick is-${type}`} data-kind={kind ?? ''}>
      <input
        type={type}
        name={name}
        checked={checked}
        disabled={disabled}
        onChange={(event) => onChange(event.target.checked)}
      />
      {icon && (
        <span className="pick-mark">
          <Icon name={icon} />
        </span>
      )}
      <span className="pick-text">
        <b>{title}</b>
        {text && <small>{text}</small>}
      </span>
      <span className="pick-tick">
        <Icon name="check" />
      </span>
    </label>
  );
}

export const FormError = ({ text }: { text: string }) =>
  text ? (
    <p className="m-error" role="alert">
      <Icon name="warn" />
      {text}
    </p>
  ) : null;

interface FormActionsProps {
  submit: string;
  busy?: boolean;
  disabled?: boolean;
  danger?: boolean;
  cancel?: string;
  onCancel: () => void;
  /** Another button on the left side. */
  children?: ReactNode;
}

/** The buttons at the bottom of a form. They stay in view while the form is scrolled. */
export function FormActions({
  submit,
  busy = false,
  disabled = false,
  danger,
  cancel = 'Cancel',
  onCancel,
  children,
}: FormActionsProps) {
  return (
    <div className="m-actions">
      {children}
      <button type="button" className="m-btn" onClick={onCancel}>
        {cancel}
      </button>
      <button
        type="submit"
        className={danger ? 'm-btn danger' : 'm-btn primary'}
        disabled={disabled || busy}
        aria-busy={busy}
      >
        {busy && <span className="m-spin" aria-hidden="true" />}
        {submit}
      </button>
    </div>
  );
}
