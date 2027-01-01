import { useState } from 'react';
import { usePasswordChange } from '../../hooks/usePasswordChange';
import { Icon } from '../patient/icons/Icon';

const FIELDS = [
  { key: 'current', label: 'Current password', autoComplete: 'current-password' },
  { key: 'next', label: 'New password', autoComplete: 'new-password' },
  { key: 'confirm', label: 'Repeat it', autoComplete: 'new-password' },
] as const;

/** Changes the password of the person who is signed in. */
export function PasswordForm({ notify }: { notify: (message: string) => void }) {
  const [visible, setVisible] = useState(false);
  const { form, set, error, saving, submit } = usePasswordChange(() =>
    notify('Password changed. Use the new one the next time you sign in.'),
  );
  return (
    <form className="setting-password" onSubmit={submit} noValidate>
      {FIELDS.map(({ key, label, autoComplete }) => (
        <label className="fld" key={key}>
          <Icon name="lock" />
          <span>
            <small>{label}</small>
            <input
              type={visible ? 'text' : 'password'}
              autoComplete={autoComplete}
              value={form[key]}
              onChange={(event) => set(key, event.target.value)}
            />
          </span>
        </label>
      ))}
      {error && (
        <p className="form-error" role="alert">
          {error}
        </p>
      )}
      <div className="setting-actions">
        <button className="page-btn is-main" type="submit" disabled={saving}>
          {saving ? 'Changing...' : 'Change password'}
        </button>
        <button
          className="page-btn"
          type="button"
          aria-pressed={visible}
          onClick={() => setVisible(!visible)}
        >
          <Icon name="eye" /> {visible ? 'Hide' : 'Show'}
        </button>
      </div>
    </form>
  );
}
