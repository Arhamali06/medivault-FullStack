import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import { useTheme } from '../hooks/useTheme';
import { adminView, type AdminView } from '../services/clinic/adminView';
import { ADMIN_PREFERENCES, ROWS_PER_PAGE, withDefaults } from '../config/preferences';
import { savePreferences, useSession } from '../services/clinic/clinicStore';
import { saveProfile } from '../services/clinic/people';
import type { AdminPreferences, AdminProfile, AdminState, AdminUser } from '../types/admin';
import type { AdminNotice, AdminTopic, AuditEntry } from '../types/clinic';

export type AdminModal =
  | { kind: 'user'; id: string }
  | { kind: 'edit-user'; id: string }
  | { kind: 'user-activity'; id: string }
  | { kind: 'review'; id: string }
  | { kind: 'reject'; id: string }
  | { kind: 'changes'; id: string }
  | { kind: 'document'; id: string; index: number }
  | { kind: 'visit'; id: string }
  | { kind: 'edit-profile' }
  | {
      kind: 'confirm';
      title: string;
      message: string;
      confirmLabel: string;
      danger?: boolean;
      onConfirm: () => void;
    };

/** Why something did not work, or null when it did. */
type Answer = Promise<string | null>;

interface AdminStore extends AdminState, AdminView {
  users: AdminUser[];
  userById: (id: string) => AdminUser | undefined;
  audit: AuditEntry[];
  /** Without the topics that are switched off in Settings. */
  notices: AdminNotice[];
  saveProfile: (changes: Partial<AdminProfile>) => Answer;
  setPreference: <K extends keyof AdminPreferences>(key: K, value: AdminPreferences[K]) => Answer;
  resetPreferences: () => Answer;
  modal: AdminModal | null;
  openModal: (modal: AdminModal) => void;
  closeModal: () => void;
  toasts: { id: number; text: string }[];
  notify: (text: string) => void;
  theme: 'light' | 'dark';
  setTheme: (theme: 'light' | 'dark') => void;
}

const AdminContext = createContext<AdminStore | null>(null);
let nextToast = 1;

/** Which preference switches a kind of notification off. */
const TOPIC_PREFERENCE: Record<AdminTopic, keyof AdminPreferences> = {
  verification: 'verificationAlerts',
  user: 'userAlerts',
  security: 'securityAlerts',
  platform: 'platformUpdates',
};

/** What the Admin sees. Changes to accounts and doctors go through services/clinic/admin.ts. */
export function AdminProvider({ children }: { children: ReactNode }) {
  const { clinic, preferences: saved, profile } = useSession();
  const [modal, setModal] = useState<AdminModal | null>(null);
  const [toasts, setToasts] = useState<AdminStore['toasts']>([]);
  const [theme, setTheme] = useTheme();

  const notify = useCallback((text: string) => {
    const id = nextToast++;
    setToasts((list) => [...list, { id, text }]);
    window.setTimeout(() => setToasts((list) => list.filter((toast) => toast.id !== id)), 3200);
  }, []);

  // Must keep the same identity between renders: Modal re-runs its focus handling when it changes.
  const closeModal = useCallback(() => setModal(null), []);

  // Appointments finish while a page is open, so look again every minute.
  const [minute, setMinute] = useState(0);
  useEffect(() => {
    const timer = window.setInterval(() => setMinute((count) => count + 1), 60000);
    return () => window.clearInterval(timer);
  }, []);

  const view = useMemo(() => {
    void minute;
    const seen = adminView(clinic);
    const users: AdminUser[] = [...seen.patients, ...seen.doctors];
    const byId = new Map(users.map((item) => [item.id, item]));
    return { ...seen, users, userById: (id: string) => byId.get(id) };
  }, [clinic, minute]);

  const preferences = useMemo(() => {
    const read = withDefaults(saved, ADMIN_PREFERENCES);
    return ROWS_PER_PAGE.includes(read.rowsPerPage) ? read : { ...read, rowsPerPage: 10 };
  }, [saved]);
  const storePreferences = useCallback(
    async (next: AdminPreferences) => {
      const problem = await savePreferences(next);
      if (problem) notify(problem);
      return problem;
    },
    [notify],
  );
  const notices = useMemo(
    () => clinic.adminNotices.filter((item) => preferences[TOPIC_PREFERENCE[item.topic]]),
    [clinic, preferences],
  );

  const value = useMemo<AdminStore>(
    () => ({
      profile,
      preferences,
      ...view,
      audit: clinic.audit,
      notices,
      saveProfile,
      setPreference: (key, next) => storePreferences({ ...preferences, [key]: next }),
      resetPreferences: () => {
        setTheme('light');
        return storePreferences(ADMIN_PREFERENCES);
      },
      modal,
      openModal: setModal,
      closeModal,
      toasts,
      notify,
      theme,
      setTheme,
    }),
    [
      profile,
      preferences,
      storePreferences,
      view,
      clinic,
      notices,
      modal,
      closeModal,
      toasts,
      notify,
      theme,
    ],
  );
  return <AdminContext.Provider value={value}>{children}</AdminContext.Provider>;
}

export function useAdmin(): AdminStore {
  const store = useContext(AdminContext);
  if (!store) throw new Error('useAdmin must be used inside <AdminProvider>');
  return store;
}
