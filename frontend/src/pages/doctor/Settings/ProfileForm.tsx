import { useState, type FormEvent } from 'react';
import { Icon } from '../../../components/patient/icons/Icon';
import type { IconName } from '../../../components/patient/icons/iconNames';
import { Dropdown } from '../../../components/patient/ui/Dropdown';
import { useDoctor } from '../../../context/DoctorStore';
import {
  SPECIALIZATION_OPTIONS,
  experienceProblem,
  feeProblem,
  toOptions,
} from '../../../data/doctorOptions';
import { useDraft } from '../../../hooks/useDraft';
import * as rule from '../../../utils/validation/rules';

/** What patients see in Find Doctors, and how MediVault reaches the doctor. */
export function ProfileForm() {
  const { profile, saveProfile, notify } = useDoctor();
  const { draft, edit, changed } = useDraft({
    name: profile.name,
    specialty: profile.specialty,
    qualifications: profile.qualifications,
    experience: String(profile.experience),
    hospital: profile.hospital,
    address: profile.address,
    fee: profile.fee === null ? '' : String(profile.fee),
    phone: rule.formatPhone(profile.phone),
    about: profile.about,
  });
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const set = (changes: Partial<typeof draft>) => {
    edit(changes);
    setError('');
  };

  const save = async (event: FormEvent) => {
    event.preventDefault();
    const problem =
      rule.fullName(draft.name) ??
      rule.required(draft.qualifications, 'Qualifications') ??
      experienceProblem(draft.experience) ??
      rule.required(draft.hospital, 'Hospital or clinic') ??
      feeProblem(draft.fee) ??
      // An account from before these were asked may not have them yet.
      (changed.includes('address') ? rule.required(draft.address, 'Clinic address') : undefined) ??
      (changed.includes('phone') ? rule.phone(draft.phone) : undefined);
    if (problem) {
      setError(problem);
      return;
    }
    const name = draft.name.trim();
    const fee = draft.fee.trim();
    const values = {
      name,
      specialty: draft.specialty,
      qualifications: draft.qualifications.trim(),
      experience: Number(draft.experience),
      hospital: draft.hospital.trim(),
      address: draft.address.trim(),
      fee: fee ? Number(fee) : null,
      phone: rule.cleanPhone(draft.phone),
      about: draft.about.trim(),
    };
    setSaving(true);
    const refused = await saveProfile({
      ...Object.fromEntries(
        Object.entries(values).filter(([key]) => changed.includes(key as keyof typeof values)),
      ),
      // The display name follows the full name until the doctor chooses a different one.
      ...(profile.displayName === profile.name && { displayName: name }),
    });
    setSaving(false);
    if (refused) {
      setError(refused);
      return;
    }
    // Shown the way it was saved, without spaces at the ends.
    edit({
      name,
      fee,
      qualifications: draft.qualifications.trim(),
      experience: String(Number(draft.experience)),
      hospital: draft.hospital.trim(),
      address: draft.address.trim(),
      about: draft.about.trim(),
    });
    notify('Profile updated.');
  };

  const field = (
    key: keyof typeof draft,
    label: string,
    icon: IconName,
    more: { inputMode?: 'numeric'; type?: string; placeholder?: string } = {},
  ) => (
    <label className="fld">
      <Icon name={icon} />
      <span>
        <small>{label}</small>
        <input
          {...more}
          value={draft[key]}
          onChange={({ target: { value } }) =>
            set({ [key]: key === 'phone' ? rule.formatPhone(value) : value })
          }
        />
      </span>
    </label>
  );

  return (
    <form onSubmit={save} noValidate>
      <div className="ff">
        {field('name', 'Full name', 'user')}
        <div className="fld">
          <Icon name="steth" />
          <span>
            <small>Specialization</small>
            <Dropdown
              ariaLabel="Specialization"
              value={draft.specialty}
              options={toOptions(SPECIALIZATION_OPTIONS, draft.specialty)}
              onChange={(specialty) => set({ specialty })}
            />
          </span>
        </div>
        {field('qualifications', 'Qualifications', 'bkm')}
        {field('experience', 'Years of experience', 'cal', { inputMode: 'numeric' })}
        {field('hospital', 'Hospital or clinic', 'bld')}
        {field('address', 'Clinic address', 'pin')}
        {field('fee', 'Consultation fee (Rs.)', 'file', {
          inputMode: 'numeric',
          placeholder: 'Not listed',
        })}
        {field('phone', 'Phone number', 'phone', { type: 'tel' })}
        <label className="fld is-wide">
          <Icon name="pen" />
          <span>
            <small>About you</small>
            <textarea
              rows={3}
              maxLength={400}
              value={draft.about}
              onChange={(event) => set({ about: event.target.value })}
            />
          </span>
        </label>
        <label className="fld">
          <Icon name="mail" />
          <span>
            <small>Email, used to sign in</small>
            <input value={profile.email} disabled />
          </span>
        </label>
        <label className="fld">
          <Icon name="shk" />
          <span>
            <small>License number, cannot be changed</small>
            <input value={profile.licenseNumber} disabled />
          </span>
        </label>
      </div>
      {error && (
        <p className="form-error" role="alert">
          {error}
        </p>
      )}
      <div className="setting-actions">
        <button type="submit" className="page-btn is-main" disabled={!changed.length || saving}>
          {saving ? 'Saving...' : 'Save profile'}
        </button>
      </div>
    </form>
  );
}
