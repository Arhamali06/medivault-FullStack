import { useEffect, useState } from 'react';
import { DoctorPhoto } from '../../../components/doctor/ui/Avatars';
import { Icon } from '../../../components/patient/icons/Icon';
import { VerificationBadge } from '../../../components/patient/ui/VerificationBadge';
import { PasswordForm } from '../../../components/settings/PasswordForm';
import { PhotoButton } from '../../../components/settings/PhotoButton';
import { SwitchRow } from '../../../components/settings/SwitchRow';
import { ThemePicker } from '../../../components/settings/ThemePicker';
import { useDoctor } from '../../../context/DoctorStore';
import { useDoctorLogout } from '../../../hooks/useDoctorLogout';
import type { DoctorPreferences } from '../../../types/doctor';
import { downloadRecordList } from '../../../utils/downloadText';
import * as rule from '../../../utils/validation/rules';
import { ProfileForm } from './ProfileForm';
import '../../../styles/settings.css';

const TOGGLES: { key: keyof DoctorPreferences; label: string; text: string }[] = [
  {
    key: 'appointmentReminders',
    label: 'Appointments',
    text: 'Tell me about new requests and changed visits.',
  },
  {
    key: 'recordAlerts',
    label: 'Shared records',
    text: 'Tell me when a patient shares records or ends it.',
  },
  {
    key: 'assistantUsesRecords',
    label: 'Assistant may read shared records',
    text: 'When this is off, the assistant cannot answer questions about patients.',
  },
];

export default function SettingsPage() {
  const {
    profile,
    saveProfile,
    preferences,
    setPreference,
    clearPreferences,
    patients,
    getDownloadable,
    theme,
    setTheme,
    openModal,
    notify,
  } = useDoctor();
  const logout = useDoctorLogout();
  const [displayName, setDisplayName] = useState(profile.displayName);
  const [nameError, setNameError] = useState('');
  useEffect(() => setDisplayName(profile.displayName), [profile.displayName]);

  const saveDisplayName = async () => {
    const problem = rule.fullName(displayName)?.replace('Full name', 'This name');
    setNameError(problem ?? '');
    if (problem) return;
    notify((await saveProfile({ displayName: displayName.trim() })) ?? 'Name saved.');
  };
  const downloadList = () => {
    const allowed = getDownloadable();
    if (!allowed.length) {
      notify('No patient has shared a record with download permission.');
      return;
    }
    downloadRecordList(allowed, patients);
    notify('List of the records you may download was saved.');
  };
  const resetPreferences = () =>
    openModal({
      kind: 'confirm',
      title: 'Reset your preferences?',
      message:
        'Notification and privacy settings and the theme go back to their defaults. Your profile, patients and appointments stay.',
      confirmLabel: 'Reset preferences',
      danger: true,
      onConfirm: () => {
        clearPreferences();
        notify('Preferences were reset.');
      },
    });

  return (
    <>
      <section className="card me">
        <PhotoButton
          hasPhoto={Boolean(profile.photo)}
          notify={notify}
          onSave={(photo) => saveProfile({ photo })}
        >
          <DoctorPhoto size={96} />
        </PhotoButton>
        <div>
          <h2>{profile.name}</h2>
          <p>{[profile.specialty, profile.hospital].filter(Boolean).join(', ')}</p>
        </div>
        <p className="me-state">
          <VerificationBadge status={profile.verification} />
          Only an administrator can change this.
        </p>
      </section>

      <div className="settings">
        <div>
          <section className="card setting">
            <h2>Your profile</h2>
            <p>Patients see this in Find Doctors.</p>
            <ProfileForm />
          </section>
          <section className="card setting">
            <h2>Password</h2>
            <p>Use at least 8 characters.</p>
            <PasswordForm notify={notify} />
          </section>
        </div>

        <div>
          <section className="card setting">
            <h2>Appearance</h2>
            <p>Used on every page of MediVault.</p>
            <ThemePicker theme={theme} onChange={setTheme} />
            <div className="setting-name">
              <label className="fld">
                <Icon name="pen" />
                <span>
                  <small>Name we greet you with</small>
                  <input
                    value={displayName}
                    aria-invalid={Boolean(nameError)}
                    onChange={(event) => {
                      setDisplayName(event.target.value);
                      setNameError('');
                    }}
                  />
                </span>
              </label>
              <button
                type="button"
                className="page-btn"
                disabled={displayName.trim() === profile.displayName}
                onClick={saveDisplayName}
              >
                Save
              </button>
            </div>
            {nameError && (
              <p className="form-error" role="alert">
                {nameError}
              </p>
            )}
          </section>

          <section className="card setting">
            <h2>Notifications and privacy</h2>
            {TOGGLES.map(({ key, label, text }) => (
              <SwitchRow
                key={key}
                label={label}
                text={text}
                checked={preferences[key]}
                onChange={(on) => setPreference(key, on)}
              />
            ))}
          </section>

          <section className="card setting">
            <h2>Your data</h2>
            <ul className="setting-data">
              <li>
                <span>
                  <b>Download a list of records</b>
                  <small>The records that patients let you download, as a table (CSV).</small>
                </span>
                <button type="button" className="page-btn small" onClick={downloadList}>
                  <Icon name="dl" /> Download
                </button>
              </li>
              <li>
                <span>
                  <b>Reset your preferences</b>
                  <small>Notifications, privacy and theme go back to the start.</small>
                </span>
                <button type="button" className="page-btn small danger" onClick={resetPreferences}>
                  Reset
                </button>
              </li>
              <li>
                <span>
                  <b>Log out</b>
                  <small>On this computer.</small>
                </span>
                <button type="button" className="page-btn small" onClick={logout}>
                  <Icon name="out" /> Log out
                </button>
              </li>
            </ul>
          </section>
        </div>
      </div>
    </>
  );
}
