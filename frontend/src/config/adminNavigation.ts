import type { IconName } from '../components/patient/icons/iconNames';
import { ADMIN_ROUTES } from '../routes/paths';

export interface AdminRoute {
  path: string;
  label: string;
  icon: IconName;
  /** Class added to the app shell so each page can scope its own styles. */
  pageClass: string;
  subtitle?: string;
}

const page = (path: string, label: string, icon: IconName, subtitle: string): AdminRoute => ({
  path,
  label,
  icon,
  subtitle,
  pageClass: `adm-${path.split('/').pop()}`,
});

export const ADMIN_MENU: AdminRoute[] = [
  { path: ADMIN_ROUTES.home, label: 'Overview', icon: 'grid', pageClass: 'adm-overview' },
  page(ADMIN_ROUTES.users, 'Users', 'users', 'Everybody who has an account.'),
  page(ADMIN_ROUTES.doctors, 'Doctors', 'steth', 'Check applications and manage accounts.'),
  page(ADMIN_ROUTES.patients, 'Patients', 'user', 'Accounts only. Medical records stay private.'),
  page(ADMIN_ROUTES.appointments, 'Appointments', 'cal', 'All visits booked on MediVault.'),
  page(ADMIN_ROUTES.activity, 'Activity', 'pulse', 'Who did what, and when.'),
  page(ADMIN_ROUTES.notifications, 'Notifications', 'bellp', 'Events you asked to be told about.'),
  page(ADMIN_ROUTES.analytics, 'Analytics', 'bars', 'Numbers over time, and reports to download.'),
];

export const ADMIN_ACCOUNT: AdminRoute[] = [
  page(ADMIN_ROUTES.settings, 'Settings', 'gear', 'Your profile, password and preferences.'),
];

export const ALL_ADMIN_ROUTES: AdminRoute[] = [...ADMIN_MENU, ...ADMIN_ACCOUNT];
