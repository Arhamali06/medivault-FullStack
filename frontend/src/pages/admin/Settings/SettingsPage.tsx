import { Link } from 'react-router-dom';
import { AdminPhoto } from '../../../components/admin/ui/AdminPhoto';
import { Icon } from '../../../components/patient/icons/Icon';
import { Dropdown } from '../../../components/patient/ui/Dropdown';
import { PasswordForm } from '../../../components/settings/PasswordForm';
import { PhotoButton } from '../../../components/settings/PhotoButton';
import { SwitchRow } from '../../../components/settings/SwitchRow';
import { ThemePicker } from '../../../components/settings/ThemePicker';
import { ROWS_PER_PAGE } from '../../../config/preferences';
import { useAdmin } from '../../../context/AdminStore';
import { useAdminActions } from '../../../hooks/useAdminActions';
import { IDLE_MINUTES } from '../../../hooks/useIdleSignOut';
import { ADMIN_ROUTES } from '../../../routes/paths';
import type { AdminPreferences } from '../../../types/admin';
import { ProfileForm } from './ProfileForm';
import '../../../styles/settings.css';

type Toggle = {
  [K in keyof AdminPreferences]: AdminPreferences[K] extends boolean ? K : never;
}[keyof AdminPreferences];

const ALERTS: { key: Toggle; label: string; text: string }[] = [
  {
    key: 'verificationAlerts',
    label: 'Doctor verification',
    text: 'New applications and decisions.',
  },
  { key: 'userAlerts', label: 'New users', text: 'Patients who open an account.' },
  {
    key: 'securityAlerts',
    label: 'Security',
    text: 'Suspended accounts and blocked sign-ins.',
  },
  { key: 'platformUpdates', label: 'MediVault', text: 'News about the platform itself.' },
];

export default function SettingsPage() {
  const {
    profile,
    saveProfile,
    preferences,
    setPreference,
    resetPreferences,
    theme,
    setTheme,
    openModal,
    notify,
  } = useAdmin();
  const { requestLogout } = useAdminActions();

  const askReset = () =>
    openModal({
      kind: 'confirm',
      title: 'Reset your preferences?',
      message:
        'Notifications, security, menu, table and theme settings go back to their defaults. Your profile and all users stay.',
      confirmLabel: 'Reset preferences',
      danger: true,
      onConfirm: async () => {
        if (!(await resetPreferences())) notify('Preferences were reset.');
      },
    });
  const row = (key: Toggle, label: string, text: string) => (
    <SwitchRow
      key={key}
      label={label}
      text={text}
      checked={preferences[key]}
      onChange={(on) => setPreference(key, on)}
    />
  );

  return (
    <>
      <section className="card me">
        <PhotoButton
          hasPhoto={Boolean(profile.photo)}
          notify={notify}
          onSave={(photo) => saveProfile({ photo })}
        >
          <AdminPhoto size={96} />
        </PhotoButton>
        <div>
          <h2>{profile.name}</h2>
          <p>Administrator</p>
        </div>
      </section>

      <div className="settings">
        <div>
          <section className="card setting">
            <h2>Your profile</h2>
            <p>Only shown in this dashboard.</p>
            <ProfileForm />
          </section>
          <section className="card setting">
            <h2>Password</h2>
            <p>Use at least 8 characters.</p>
            <PasswordForm notify={notify} />
          </section>
          <section className="card setting">
            <h2>Security and account</h2>
            {row(
              'autoSignOut',
              'Sign out by itself',
              `After ${IDLE_MINUTES} minutes in which nothing happens.`,
            )}
            <ul className="setting-data">
              <li>
                <span>
                  <b>Audit log</b>
                  <small>Who did what on MediVault, and when.</small>
                </span>
                <Link className="page-btn small" to={ADMIN_ROUTES.activity}>
                  Open
                </Link>
              </li>
              <li>
                <span>
                  <b>Reset your preferences</b>
                  <small>Notifications, tables, menu and theme go back to the start.</small>
                </span>
                <button type="button" className="page-btn small danger" onClick={askReset}>
                  Reset
                </button>
              </li>
              <li>
                <span>
                  <b>Log out</b>
                  <small>On this computer.</small>
                </span>
                <button type="button" className="page-btn small" onClick={requestLogout}>
                  <Icon name="out" /> Log out
                </button>
              </li>
            </ul>
          </section>
        </div>

        <div>
          <section className="card setting">
            <h2>Appearance</h2>
            <p>Used on every page of MediVault.</p>
            <ThemePicker theme={theme} onChange={setTheme} />
            <div className="setting-look">
              {row('compactMenu', 'Small menu', 'Shows only the icons.')}
              <div className="switch">
                <span>
                  <b>Rows in a table</b>
                  <small>How many are shown on one page.</small>
                </span>
                <div className="tool">
                  <Dropdown
                    ariaLabel="Rows per page"
                    value={String(preferences.rowsPerPage)}
                    options={ROWS_PER_PAGE.map((size) => ({
                      label: String(size),
                      value: String(size),
                    }))}
                    onChange={(value) => setPreference('rowsPerPage', Number(value))}
                  />
                </div>
              </div>
            </div>
          </section>
          <section className="card setting">
            <h2>Notifications</h2>
            {ALERTS.map(({ key, label, text }) => row(key, label, text))}
          </section>
        </div>
      </div>
    </>
  );
}
