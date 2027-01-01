import { useState, type FormEvent } from 'react';
import { Icon } from '../../../components/patient/icons/Icon';
import { useAdmin } from '../../../context/AdminStore';
import { useDraft } from '../../../hooks/useDraft';
import * as rule from '../../../utils/validation/rules';

/** Name and phone number of the administrator. */
export function ProfileForm() {
  const { profile, saveProfile, notify } = useAdmin();
  const { draft, edit, changed } = useDraft({
    name: profile.name,
    phone: rule.formatPhone(profile.phone),
  });
  const [error, setError] = useState('');
  const set = (changes: Partial<typeof draft>) => {
    edit(changes);
    setError('');
  };

  const save = async (event: FormEvent) => {
    event.preventDefault();
    const name = draft.name.trim();
    const problem =
      rule.fullName(name) ??
      (changed.includes('phone') ? rule.phone(draft.phone) : undefined) ??
      (await saveProfile({
        name,
        ...(changed.includes('phone') && { phone: rule.cleanPhone(draft.phone) }),
      }));
    if (problem) {
      setError(problem);
      return;
    }
    edit({ name });
    notify('Profile updated.');
  };

  return (
    <form onSubmit={save} noValidate>
      <div className="ff">
        <label className="fld">
          <Icon name="user" />
          <span>
            <small>Full name</small>
            <input value={draft.name} onChange={(event) => set({ name: event.target.value })} />
          </span>
        </label>
        <label className="fld">
          <Icon name="phone" />
          <span>
            <small>Phone number</small>
            <input
              type="tel"
              value={draft.phone}
              onChange={(event) => set({ phone: rule.formatPhone(event.target.value) })}
            />
          </span>
        </label>
        <label className="fld is-wide">
          <Icon name="mail" />
          <span>
            <small>Email, used to sign in. It stays the same.</small>
            <input value={profile.email} disabled />
          </span>
        </label>
      </div>
      {error && (
        <p className="form-error" role="alert">
          {error}
        </p>
      )}
      <div className="setting-actions">
        <button type="submit" className="page-btn is-main" disabled={!changed.length}>
          Save profile
        </button>
      </div>
    </form>
  );
}
