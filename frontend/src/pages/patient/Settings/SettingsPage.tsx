import { ProfileForm } from '../../../components/patient/profile/ProfileForm';
import { useEffect, useState } from 'react';
import { useApp } from '../../../context/AppStore';
import { useLogoutRequest } from '../../../hooks/useLogoutRequest';
import { usePasswordChange } from '../../../hooks/usePasswordChange';
import { Icon } from '../../../components/patient/icons/Icon';
import { images } from '../../../assets';
import { downloadCsv } from '../../../utils/downloadCsv';
import { getInitials } from '../../../utils/initials';
import { listOf, profileCompletion } from '../../../utils/profileCompletion';
import * as rule from '../../../utils/validation/rules';
import './SettingsPage.css';

const TOGGLES = [
  { key: 'appointmentReminders', label: 'Appointment notifications' },
  { key: 'accessActivity', label: 'Record sharing notifications' },
  { key: 'assistantAccess', label: 'Allow assistant to use record metadata' },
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
  const { missing } = profileCompletion(profile);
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
        'An account can only be deleted by the MediVault administrator, so please contact them. You can remove your records, files and appointments yourself with "Clear All Data".',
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
  return (
    <>
      <section className="sb2">
        <div className="me">
          <span className="me-initials" aria-hidden="true">
            {getInitials(profile.fullName)}
          </span>
        </div>
        <div className="profile-identity">
          <h2>{profile.fullName}</h2>
          <div className="pid">{profile.email}</div>
        </div>
        <button className="eb" type="button" onClick={() => openModal({ kind: 'edit-profile' })}>
          <Icon name="pen" /> Edit Profile
        </button>
      </section>
      <section className="g7">
        <div className="col2">
          <div className="card pc2" id="personal-information">
            <div className="ph">
              <div className="pi">
                <Icon name="person" />
              </div>
              <div>
                <h3>Personal Information</h3>
                <small>
                  {missing.length
                    ? `Still missing: ${listOf(missing)}.`
                    : 'Update your personal details and contact information.'}
                </small>
              </div>
            </div>
            <ProfileForm />
          </div>
          <div className="card pc2">
            <div className="ph">
              <div className="pi">
                <Icon name="users" />
              </div>
              <div>
                <h3>Emergency Contact</h3>
                <small>Saved with your account; not used for emergency response.</small>
              </div>
            </div>
            <div className="ff">
              <label className="fld">
                <Icon name="user" />
                <span>
                  <small>Contact Name</small>
                  <input
                    value={emergency.name}
                    onChange={(event) => editEmergency({ name: event.target.value })}
                  />
                </span>
              </label>
              <label className="fld">
                <Icon name="phone" />
                <span>
                  <small>Contact Phone</small>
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
            <div className="emergency-actions">
              <button type="button" className="sv" onClick={saveEmergency}>
                Save Emergency Contact
              </button>
              <button
                type="button"
                className="cn"
                onClick={() => {
                  storeEmergency('', '');
                  notify('Emergency contact removed.');
                }}
              >
                Remove emergency contact
              </button>
            </div>
          </div>
          <div className="card pc2">
            <div className="ph">
              <div className="pi">
                <Icon name="lock" />
              </div>
              <div>
                <h3>Security</h3>
                <small>
                  {hasPassword ? 'Use at least 8 characters.' : 'You sign in with Google.'}
                </small>
              </div>
            </div>
            {!hasPassword ? (
              <p className="google-note">
                Your account has no MediVault password, because Google signs you in. If you want one
                too, log out and choose “Forgot Password?” on the sign-in page.
              </p>
            ) : (
              <form className="password-form" onSubmit={password.submit} noValidate>
                <label className="m-field">
                  Current password
                  <input
                    type="password"
                    autoComplete="current-password"
                    value={password.form.current}
                    onChange={(event) => password.set('current', event.target.value)}
                  />
                </label>
                <label className="m-field">
                  New password
                  <input
                    type="password"
                    autoComplete="new-password"
                    value={password.form.next}
                    onChange={(event) => password.set('next', event.target.value)}
                  />
                </label>
                <label className="m-field">
                  Confirm new password
                  <input
                    type="password"
                    autoComplete="new-password"
                    value={password.form.confirm}
                    onChange={(event) => password.set('confirm', event.target.value)}
                  />
                </label>
                {password.error && (
                  <p className="form-error" role="alert">
                    {password.error}
                  </p>
                )}
                <button className="sv" type="submit" disabled={password.saving}>
                  {password.saving ? 'Changing...' : 'Change Password'}
                </button>
              </form>
            )}
          </div>
        </div>
        <div className="col2">
          <div className="card ap2">
            <img className="im" src={images.settingsLaptop} alt="" />
            <div className="ph">
              <div className="pi">
                <Icon name="pal" />
              </div>
              <div>
                <h3>Appearance Settings</h3>
                <small>Theme changes apply across the application.</small>
              </div>
            </div>
            <div className="in">
              <h4>Theme Preference</h4>
              <div className="th">
                <button
                  className={theme === 'light' ? 'on' : ''}
                  aria-pressed={theme === 'light'}
                  onClick={() => setTheme('light')}
                >
                  <Icon name="sun" />
                  Light
                </button>
                <button
                  className={theme === 'dark' ? 'on' : ''}
                  aria-pressed={theme === 'dark'}
                  onClick={() => setTheme('dark')}
                >
                  <Icon name="moon" />
                  Dark
                </button>
              </div>
              <h4>Display Name</h4>
              <label className="dn">
                <input
                  aria-label="Display name"
                  value={displayName}
                  onChange={(event) => setDisplayName(event.target.value)}
                  placeholder={profile.fullName}
                />
                <Icon name="pen" />
              </label>
              <button
                type="button"
                className="sv"
                onClick={async () => {
                  const saved = { ...profile, displayName: displayName.trim() };
                  notify((await saveProfile(saved)) ?? 'Display name saved.');
                }}
              >
                Save Display Name
              </button>
            </div>
          </div>
          <div className="card pc2 preference-card">
            <div className="ph">
              <div className="pi">
                <Icon name="bellp" />
              </div>
              <div>
                <h3>Notifications &amp; Privacy</h3>
                <small>Preferences are saved with your account.</small>
              </div>
            </div>
            {TOGGLES.map(({ key, label }) => (
              <label className="preference-toggle" key={key}>
                <span>{label}</span>
                <input
                  type="checkbox"
                  checked={preferences[key]}
                  onChange={(event) => setPreferences({ [key]: event.target.checked })}
                />
              </label>
            ))}
            <p className="m-text">
              AI record access has no effect until an AI service is configured.
            </p>
          </div>
          <div className="card pc2">
            <div className="ph">
              <div className="pi">
                <Icon name="bolt" />
              </div>
              <div>
                <h3>Quick Actions</h3>
                <small>Manage the data of your account.</small>
              </div>
            </div>
            <div className="qb">
              <button onClick={() => openModal({ kind: 'upload' })}>
                <Icon name="up" />
                Upload Record
              </button>
              <button onClick={downloadRecords}>
                <Icon name="dl" />
                Download Records
              </button>
              <button onClick={clearData}>
                <Icon name="trash" />
                Clear All Data
              </button>
              <button className="rd" onClick={logout}>
                <Icon name="out" />
                Log Out
              </button>
            </div>
          </div>
          <div className="card dz">
            <div className="ph">
              <div className="pi">
                <Icon name="warn" />
              </div>
              <div>
                <h3>Danger Zone</h3>
                <small>These actions only change your own data.</small>
              </div>
            </div>
            <button className="db" onClick={clearData}>
              <Icon name="trash" />
              <span>
                <b>Clear All Data</b>
                <small>Remove records, appointments, shares, notifications, and chat.</small>
              </span>
            </button>
            <button className="db" onClick={askDeleteAccount}>
              <Icon name="user" />
              <span>
                <b>Delete Account</b>
                <small>Only the administrator can delete an account.</small>
              </span>
            </button>
          </div>
        </div>
      </section>
    </>
  );
}
