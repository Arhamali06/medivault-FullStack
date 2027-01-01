import { useEffect, useState } from 'react';
import { ProfileForm } from '../../../components/patient/profile/ProfileForm';
import { useApp } from '../../../context/AppStore';
import { useLogoutRequest } from '../../../hooks/useLogoutRequest';
import { usePasswordChange } from '../../../hooks/usePasswordChange';
import { Icon } from '../../../components/patient/icons/Icon';
import { downloadCsv } from '../../../utils/downloadCsv';
import { getInitials } from '../../../utils/initials';
import { listOf, profileCompletion } from '../../../utils/profileCompletion';
import * as rule from '../../../utils/validation/rules';
import './SettingsPage.css';

const TOGGLES = [
  {
    key: 'appointmentReminders',
    label: 'Appointments',
    text: 'Tell me when a doctor accepts, rejects or cancels a visit.',
  },
  {
    key: 'accessActivity',
    label: 'Record sharing',
    text: 'Tell me about requests for my records and what happens to them.',
  },
  {
    key: 'assistantAccess',
    label: 'AI assistant may read my records',
    text: 'When this is off, the assistant cannot answer questions about them.',
  },
] as const;

export default function SettingsPage() {
  const {
    profile,
    hasPassword,
    saveProfile,
    preferences,
    setPreferences,
    theme,
    setTheme,
    notify,
    openModal,
    clearAllData,
    records,
  } = useApp();
  const { percent, missing } = profileCompletion(profile);
  const [displayName, setDisplayName] = useState(profile.displayName);
  // Edited as a draft; only "Save Emergency Contact" stores it.
  const [emergency, setEmergency] = useState({
    name: preferences.emergencyName,
    phone: preferences.emergencyPhone,
  });
  const [emergencyError, setEmergencyError] = useState('');
  const editEmergency = (change: Partial<typeof emergency>) => {
    setEmergency((current) => ({ ...current, ...change }));
    setEmergencyError('');
  };
  const storeEmergency = async (name: string, phone: string) => {
    setEmergency({ name, phone });
    setEmergencyError('');
    return setPreferences({ emergencyName: name, emergencyPhone: phone });
  };
  const saveEmergency = async () => {
    const problem = rule.fullName(emergency.name) ?? rule.phone(emergency.phone);
    if (problem) {
      setEmergencyError(problem);
      return;
    }
    const refused = await storeEmergency(emergency.name.trim(), rule.cleanPhone(emergency.phone));
    if (!refused) notify('Emergency contact saved.');
  };
  const password = usePasswordChange(() =>
    notify('Password changed. Use the new one the next time you sign in.'),
  );

  useEffect(() => {
    setDisplayName(profile.displayName);
  }, [profile.displayName]);

  // Changed in another tab: show the newer values.
  useEffect(() => {
    setEmergency({ name: preferences.emergencyName, phone: preferences.emergencyPhone });
  }, [preferences.emergencyName, preferences.emergencyPhone]);

  /** Deleting accounts is not possible yet: doctors have to keep the visits they had. */
  const askDeleteAccount = () =>
    openModal({
      kind: 'confirm',
      title: 'Delete your account?',
      message:
        'An account can only be deleted by the MediVault administrator, so please contact them. You can remove your records, files and appointments yourself with "Clear all data".',
      confirmLabel: 'Close',
      onConfirm: () => undefined,
    });
  const clearData = () =>
    openModal({
      kind: 'confirm',
      title: 'Clear all data?',
      message:
        'This clears your medical records and uploaded files, appointments, sharing entries, notifications, and chat. Doctors keep the appointments they accepted; upcoming ones are cancelled. Your profile, medical history, emergency contact, saved doctors, and preferences stay.',
      confirmLabel: 'Clear data',
      danger: true,
      onConfirm: async () => {
        const problem = await clearAllData();
        notify(problem ?? 'Records, appointments, shares, notifications, and chat were cleared.');
      },
    });
  const downloadRecords = () => {
    downloadCsv(
      'medivault-records.csv',
      ['Title', 'Provider', 'Record date', 'Uploaded', 'Category', 'Description', 'Status'],
      records.map((record) => [
        record.title,
        record.provider,
        record.recordDate,
        record.uploadedAt,
        record.category,
        record.description,
        record.status,
      ]),
    );
    notify('Medical records exported as CSV.');
  };
  const logout = useLogoutRequest();
  const fields = {
    current: 'Current password',
    next: 'New password',
    confirm: 'Repeat it',
  } as const;

  return (
    <>
      <section className="card me">
        <span className="me-face" aria-hidden="true">
          <svg viewBox="0 0 100 100" focusable="false">
            <circle cx="50" cy="50" r="47" />
            <circle cx="50" cy="50" r="47" pathLength="100" strokeDasharray={`${percent} 100`} />
          </svg>
          {getInitials(profile.fullName)}
        </span>
        <div>
          <h2>{profile.fullName}</h2>
          <p>{profile.email}</p>
        </div>
        <p className="me-state">
          {missing.length ? (
            <>
              <b>{percent}% complete.</b> Add your {listOf(missing)}, so doctors can reach and treat
              you better.
            </>
          ) : (
            <>
              <b>Your profile is complete.</b>
            </>
          )}
        </p>
      </section>

      <div className="settings">
        <div>
          <section className="card setting">
            <h2>Personal information</h2>
            <p>Your contact details and blood group.</p>
            <ProfileForm />
          </section>

          <section className="card setting">
            <h2>Emergency contact</h2>
            <p>Saved with your account. MediVault does not call this person for you.</p>
            <div className="ff">
              <label className="fld">
                <Icon name="user" />
                <span>
                  <small>Contact name</small>
                  <input
                    value={emergency.name}
                    onChange={(event) => editEmergency({ name: event.target.value })}
                  />
                </span>
              </label>
              <label className="fld">
                <Icon name="phone" />
                <span>
                  <small>Contact phone</small>
                  <input
                    type="tel"
                    value={rule.formatPhone(emergency.phone)}
                    onChange={(event) =>
                      editEmergency({ phone: rule.formatPhone(event.target.value) })
                    }
                  />
                </span>
              </label>
            </div>
            {emergencyError && (
              <p className="form-error" role="alert">
                {emergencyError}
              </p>
            )}
            <div className="setting-actions">
              <button type="button" className="page-btn is-main" onClick={saveEmergency}>
                Save contact
              </button>
              {preferences.emergencyName && (
                <button
                  type="button"
                  className="page-btn"
                  onClick={async () => {
                    const refused = await storeEmergency('', '');
                    if (!refused) notify('Emergency contact removed.');
                  }}
                >
                  Remove
                </button>
              )}
            </div>
          </section>

          <section className="card setting">
            <h2>Password</h2>
            {!hasPassword ? (
              <p>
                You sign in with Google, so your account has no MediVault password. If you want one
                too, log out and choose “Forgot Password?” on the sign-in page.
              </p>
            ) : (
              <>
                <p>Use at least 8 characters.</p>
                <form className="setting-password" onSubmit={password.submit} noValidate>
                  {(Object.keys(fields) as (keyof typeof fields)[]).map((key) => (
                    <label className="fld" key={key}>
                      <Icon name="lock" />
                      <span>
                        <small>{fields[key]}</small>
                        <input
                          type="password"
                          autoComplete={key === 'current' ? 'current-password' : 'new-password'}
                          value={password.form[key]}
                          onChange={(event) => password.set(key, event.target.value)}
                        />
                      </span>
                    </label>
                  ))}
                  {password.error && (
                    <p className="form-error" role="alert">
                      {password.error}
                    </p>
                  )}
                  <div className="setting-actions">
                    <button className="page-btn is-main" type="submit" disabled={password.saving}>
                      {password.saving ? 'Changing...' : 'Change password'}
                    </button>
                  </div>
                </form>
              </>
            )}
          </section>
        </div>

        <div>
          <section className="card setting">
            <h2>Appearance</h2>
            <p>Used on every page of MediVault.</p>
            <div className="themes">
              {(['light', 'dark'] as const).map((name) => (
                <button
                  key={name}
                  type="button"
                  className={`theme-${name}`}
                  aria-pressed={theme === name}
                  onClick={() => setTheme(name)}
                >
                  {/* A small picture of the dashboard in this theme. */}
                  <span aria-hidden="true">
                    <i />
                    <i />
                    <i />
                    <i />
                  </span>
                  <b>
                    <Icon name={name === 'light' ? 'sun' : 'moon'} />
                    {name === 'light' ? 'Light' : 'Dark'}
                  </b>
                </button>
              ))}
            </div>
            <div className="setting-name">
              <label className="fld">
                <Icon name="pen" />
                <span>
                  <small>Name we greet you with</small>
                  <input
                    value={displayName}
                    onChange={(event) => setDisplayName(event.target.value)}
                    placeholder={profile.fullName}
                  />
                </span>
              </label>
              <button
                type="button"
                className="page-btn"
                disabled={displayName.trim() === profile.displayName}
                onClick={async () => {
                  const saved = { ...profile, displayName: displayName.trim() };
                  notify((await saveProfile(saved)) ?? 'Display name saved.');
                }}
              >
                Save
              </button>
            </div>
          </section>

          <section className="card setting">
            <h2>Notifications and privacy</h2>
            {TOGGLES.map(({ key, label, text }) => (
              <label className="switch" key={key}>
                <span>
                  <b>{label}</b>
                  <small>{text}</small>
                </span>
                <input
                  type="checkbox"
                  role="switch"
                  checked={preferences[key]}
                  onChange={(event) => setPreferences({ [key]: event.target.checked })}
                />
              </label>
            ))}
          </section>

          <section className="card setting">
            <h2>Your data</h2>
            <ul className="setting-data">
              <li>
                <span>
                  <b>Download a list of your records</b>
                  <small>
                    A table with titles, dates and hospitals (CSV). Files are not in it.
                  </small>
                </span>
                <button type="button" className="page-btn small" onClick={downloadRecords}>
                  <Icon name="dl" /> Download
                </button>
              </li>
              <li>
                <span>
                  <b>Clear all data</b>
                  <small>Removes records, appointments, shares, notifications and chat.</small>
                </span>
                <button type="button" className="page-btn small danger" onClick={clearData}>
                  <Icon name="trash" /> Clear
                </button>
              </li>
              <li>
                <span>
                  <b>Delete your account</b>
                  <small>Only the administrator can do this.</small>
                </span>
                <button type="button" className="page-btn small danger" onClick={askDeleteAccount}>
                  How to delete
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
