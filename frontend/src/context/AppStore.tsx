import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { INITIAL_CHAT, getBotReply, type ChatMessage } from '../data/patientData';
import * as appointmentService from '../services/clinic/appointments';
import { patientsOf } from '../services/clinic/access';
import { isDoctorListed } from '../services/clinic/accounts';
import { refreshClinic, savePreferences, useSession } from '../services/clinic/clinicStore';
import * as people from '../services/clinic/people';
import * as recordService from '../services/clinic/records';
import { declineRecordRequest } from '../services/clinic/requests';
import type {
  HistoryEntry,
  HistoryKind,
  MedicalRecord,
  Notice,
  NoticeTopic,
  SharePermission,
} from '../types/clinic';
import type {
  AppointmentView,
  DoctorListing,
  PatientPreferences,
  PatientProfile,
  RecordRequestView,
  SharedAccess,
} from '../types/patient';
import { availabilityLabel, closedReason, slotsOn, type OpenSlot } from '../utils/schedule';
import { useTheme } from '../hooks/useTheme';
import { PATIENT_PREFERENCES, withDefaults } from '../config/preferences';

export type { PatientProfile } from '../types/patient';

export type ModalState =
  | {
      kind: 'upload';
      files?: File[];
      answering?: { requestId: string; selected: string[] };
    }
  | { kind: 'edit-profile' }
  | { kind: 'record'; id: string }
  | { kind: 'edit-record'; id: string }
  | {
      kind: 'share';
      recordId?: string;
      doctorId?: string;
      requestId?: string;
      selected?: string[];
    }
  | { kind: 'decline-request'; id: string }
  | { kind: 'doctor'; id: string }
  | { kind: 'history'; entry: HistoryKind; id?: string }
  | {
      kind: 'confirm';
      title: string;
      message: string;
      confirmLabel: string;
      /** Label of the button that closes the dialog without acting. Defaults to "Cancel". */
      cancelLabel?: string;
      danger?: boolean;
      onConfirm: () => void;
    };

interface Toast {
  id: number;
  text: string;
}

interface UploadResult {
  added: number;
  errors: string[];
}

/** A chosen file together with what the patient entered about it. */
export interface UploadDraft {
  file: File;
  title: string;
  category: string;
  recordDate: string;
  description: string;
}

/** The bookable times of a doctor on one day. Says nothing about who took the other ones. */
export interface DayPlan {
  slots: OpenSlot[];
  /** Why nothing can be booked; '' when the doctor works that day. */
  closed: string;
}

/** Why something did not work, or null when it did. */
type Answer = Promise<string | null>;

const saveProfile = ({ fullName, ...details }: PatientProfile): Answer =>
  people.saveProfile({ ...details, name: fullName });

const actions = {
  removeRecord: recordService.removeRecord,
  updateRecord: recordService.updateRecord,
  saveHistoryEntry: people.saveHistoryEntry,
  removeHistoryEntry: people.removeHistoryEntry,
  requestAppointment: appointmentService.requestAppointment,
  cancelAppointment: appointmentService.cancelByPatient,
  addShare: (
    doctorId: string,
    recordIds: string[],
    permission: SharePermission,
    expiresAt: string,
    requestId?: string,
  ) => recordService.shareRecords({ doctorId, recordIds, permission, expiresAt, requestId }),
  declineRequest: declineRecordRequest,
  revokeShare: recordService.revokeShare,
  saveProfile,
  markNotificationRead: people.markNoticesRead,
  markAllNotificationsRead: () => people.markNoticesRead(),
};

interface AppStore {
  records: MedicalRecord[];
  removeRecord: (id: string) => Answer;
  updateRecord: (id: string, details: recordService.RecordDetails) => Answer;
  filter: string;
  setFilter: (category: string) => void;
  addRecords: (drafts: UploadDraft[]) => Promise<UploadResult>;
  history: HistoryEntry[];
  saveHistoryEntry: (draft: people.HistoryDraft, id?: string) => Answer;
  removeHistoryEntry: (id: string) => Answer;
  appointments: AppointmentView[];
  /** Sends a request to the doctor. Returns why it was not sent, or null. */
  requestAppointment: (request: {
    doctorId: string;
    date: string;
    time: string;
    reason: string;
  }) => Answer;
  cancelAppointment: (id: string) => Answer;
  planOf: (doctorId: string, date: string) => DayPlan;
  doctors: DoctorListing[];
  /** Doctors who accepted an appointment of this patient; records can be shared with them. */
  myDoctors: DoctorListing[];
  savedDoctorIds: string[];
  toggleSavedDoctor: (id: string) => Answer;
  shares: SharedAccess[];
  addShare: (
    doctorId: string,
    recordIds: string[],
    permission: SharePermission,
    expiresAt: string,
    requestId?: string,
  ) => Promise<recordService.ShareResult>;
  /** Doctors asking for records; see requestStatusOf for the status to show. */
  requests: RecordRequestView[];
  declineRequest: (id: string, message: string) => Answer;
  /** Ends a whole share, or the access to one record of it. */
  revokeShare: (id: string, recordId?: string) => Answer;
  /** False for somebody who only signs in with Google. */
  hasPassword: boolean;
  profile: PatientProfile;
  /** Returns why the profile was not saved, or null. */
  saveProfile: (profile: PatientProfile) => Answer;
  preferences: PatientPreferences;
  setPreferences: (changes: Partial<PatientPreferences>) => Answer;
  notifications: Notice[];
  markNotificationRead: (id: string) => Answer;
  markAllNotificationsRead: () => Answer;
  modal: ModalState | null;
  openModal: (modal: ModalState) => void;
  closeModal: () => void;
  toasts: Toast[];
  notify: (text: string) => void;
  messages: ChatMessage[];
  typing: boolean;
  /** Returns false (and sends nothing) while a reply is pending or the text is blank. */
  sendMessage: (text: string) => boolean;
  collapsed: boolean;
  toggleCollapsed: () => void;
  theme: 'light' | 'dark';
  setTheme: (theme: 'light' | 'dark') => void;
  clearAllData: () => Answer;
}

const AppContext = createContext<AppStore | null>(null);
const MAX_FILE_SIZE = 10 * 1024 * 1024;

/** Which preference switches a kind of notification off. */
const TOPIC_PREFERENCE: Partial<Record<NoticeTopic, 'appointmentReminders' | 'accessActivity'>> = {
  appointment: 'appointmentReminders',
  record: 'accessActivity',
};

/** Ids for toasts and chat messages, which are never saved. Saved items use createId(). */
let nextId = 100;

/** Everything the signed-in patient sees and does. The data itself lives in services/clinic. */
export function AppProvider({ patientId, children }: { patientId: string; children: ReactNode }) {
  const { clinic, preferences: saved, hasPassword } = useSession();
  const [filter, setFilter] = useState('All Records');
  const [modal, setModal] = useState<ModalState | null>(null);
  const [toasts, setToasts] = useState<Toast[]>([]);
  const [messages, setMessages] = useState(INITIAL_CHAT);
  const [typing, setTyping] = useState(false);
  const [collapsed, setCollapsed] = useState(false);
  const [theme, setTheme] = useTheme();
  const replyTimer = useRef<number | null>(null);

  const notify = useCallback((text: string) => {
    const id = nextId++;
    setToasts((list) => [...list, { id, text }]);
    window.setTimeout(() => setToasts((list) => list.filter((toast) => toast.id !== id)), 3200);
  }, []);

  const preferences = useMemo(() => withDefaults(saved, PATIENT_PREFERENCES), [saved]);
  const setPreferences = useCallback(
    async (changes: Partial<PatientPreferences>) => {
      const problem = await savePreferences({ ...preferences, ...changes });
      if (problem) notify(problem);
      return problem;
    },
    [preferences, notify],
  );

  // Appointments finish and permissions expire while a page is open, so look again every minute.
  const [minute, setMinute] = useState(0);
  useEffect(() => {
    const timer = window.setInterval(() => setMinute((count) => count + 1), 60000);
    return () => window.clearInterval(timer);
  }, []);

  /** Only what belongs to this patient. */
  const own = useMemo(() => {
    void minute;
    const mine = (item: { patientId: string }) => item.patientId === patientId;
    const doctorById = new Map(clinic.doctors.map((doctor) => [doctor.id, doctor]));
    const label = (doctorId: string) => {
      const doctor = doctorById.get(doctorId);
      return {
        doctorName: doctor?.name ?? 'Unknown doctor',
        specialty: doctor?.specialty ?? '',
        hospital: doctor?.hospital ?? '',
      };
    };
    const doctors = clinic.doctors.map<DoctorListing>((doctor) => ({
      ...doctor,
      listed: isDoctorListed(clinic, doctor),
      availability: availabilityLabel(
        doctor.schedule,
        clinic.appointments.filter((item) => item.doctorId === doctor.id),
      ),
    }));
    return {
      records: clinic.records.filter(mine),
      history: clinic.history.filter(mine),
      appointments: clinic.appointments
        .filter((item) => mine(item) && !item.hiddenForPatient)
        .map<AppointmentView>((item) => ({ ...item, ...label(item.doctorId) })),
      shares: clinic.shares
        .filter(mine)
        .map<SharedAccess>((item) => ({ ...item, ...label(item.doctorId) })),
      requests: clinic.requests
        .filter(mine)
        .map<RecordRequestView>((item) => ({ ...item, ...label(item.doctorId) })),
      doctors,
      myDoctors: doctors.filter((doctor) => patientsOf(clinic, doctor.id).has(patientId)),
    };
  }, [clinic, patientId, minute]);

  const notifications = useMemo(
    () =>
      clinic.notices.filter((item) => {
        const key = TOPIC_PREFERENCE[item.topic];
        return item.userId === patientId && (!key || preferences[key]);
      }),
    [clinic, patientId, preferences],
  );

  const patient = clinic.patients.find((item) => item.id === patientId);
  const profile = useMemo<PatientProfile>(
    () => ({
      fullName: patient?.name ?? '',
      displayName: patient?.displayName ?? '',
      email: patient?.email ?? '',
      phone: patient?.phone ?? '',
      dateOfBirth: patient?.dateOfBirth ?? '',
      gender: patient?.gender ?? '',
      bloodGroup: patient?.bloodGroup ?? '',
      address: patient?.address ?? '',
    }),
    [patient],
  );

  const cancelReply = useCallback(() => {
    if (replyTimer.current !== null) window.clearTimeout(replyTimer.current);
    replyTimer.current = null;
    setTyping(false);
  }, []);

  useEffect(() => cancelReply, [cancelReply]);

  // Must keep the same identity between renders: Modal re-runs its focus handling when it changes.
  const closeModal = useCallback(() => setModal(null), []);

  const addRecords = useCallback(async (drafts: UploadDraft[]): Promise<UploadResult> => {
    const errors: string[] = [];
    const valid = drafts.filter(({ file, ...details }) => {
      const ext = file.name.split('.').pop()?.toLowerCase() ?? '';
      const problem = !['pdf', 'jpg', 'jpeg', 'png'].includes(ext)
        ? 'use PDF, JPG, or PNG files.'
        : file.size === 0
          ? 'this file is empty.'
          : file.size > MAX_FILE_SIZE
            ? 'the maximum file size is 10 MB.'
            : recordService.detailsProblem(details);
      if (problem) errors.push(`${file.name}: ${problem}`);
      return !problem;
    });

    let added = 0;
    // One at a time, so a slow connection is not asked to send several large files at once.
    for (const { file, ...details } of valid) {
      const problem = await recordService.uploadRecord(file, details);
      if (problem) errors.push(`${file.name}: ${problem.replace(`${file.name}: `, '')}`);
      else added += 1;
    }
    if (added) await refreshClinic();
    return { added, errors };
  }, []);

  const planOf = useCallback(
    (doctorId: string, date: string): DayPlan => {
      const doctor = clinic.doctors.find((item) => item.id === doctorId);
      if (!doctor || !date) return { slots: [], closed: '' };
      if (closedReason(doctor.schedule, date)) {
        const { message } = doctor.schedule;
        const note = date === doctor.schedule.unavailableOn && message ? ` "${message}"` : '';
        return { slots: [], closed: `${doctor.name} is not available on this date.${note}` };
      }
      const visits = clinic.appointments.filter((item) => item.doctorId === doctorId);
      return { slots: slotsOn(doctor.schedule, visits, date), closed: '' };
    },
    [clinic],
  );

  const sendMessage = useCallback((text: string): boolean => {
    const clean = text.trim();
    if (!clean || replyTimer.current !== null) return false;
    setMessages((list) => [...list, { id: nextId++, from: 'user', text: clean }]);
    setTyping(true);
    replyTimer.current = window.setTimeout(() => {
      replyTimer.current = null;
      setMessages((list) => [...list, { id: nextId++, from: 'bot', text: getBotReply(clean) }]);
      setTyping(false);
    }, 500);
    return true;
  }, []);

  const clearAllData = useCallback(async () => {
    const problem = await recordService.clearPatientData();
    if (problem) return problem;
    cancelReply();
    setMessages(INITIAL_CHAT);
    setFilter('All Records');
    return null;
  }, [cancelReply]);

  const savedDoctorIds = useMemo(() => patient?.savedDoctorIds ?? [], [patient]);
  const toggleSavedDoctor = useCallback(
    (id: string) => people.setDoctorSaved(patientId, id, !savedDoctorIds.includes(id)),
    [patientId, savedDoctorIds],
  );

  const value = useMemo<AppStore>(
    () => ({
      ...own,
      ...actions,
      filter,
      setFilter,
      addRecords,
      planOf,
      savedDoctorIds,
      toggleSavedDoctor,
      profile,
      hasPassword,
      preferences,
      setPreferences,
      notifications,
      modal,
      openModal: setModal,
      closeModal,
      toasts,
      notify,
      messages,
      typing,
      sendMessage,
      collapsed,
      toggleCollapsed: () => setCollapsed((current) => !current),
      theme,
      setTheme,
      clearAllData,
    }),
    [
      own,
      filter,
      addRecords,
      planOf,
      savedDoctorIds,
      toggleSavedDoctor,
      profile,
      hasPassword,
      preferences,
      setPreferences,
      notifications,
      modal,
      closeModal,
      toasts,
      notify,
      messages,
      typing,
      sendMessage,
      collapsed,
      theme,
      clearAllData,
    ],
  );
  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
}

export function useApp(): AppStore {
  const store = useContext(AppContext);
  if (!store) throw new Error('useApp must be used inside <AppProvider>');
  return store;
}
