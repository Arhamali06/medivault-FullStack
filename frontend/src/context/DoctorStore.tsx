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
import { answerFor, summarizeUpload, type Reply } from '../data/doctorAssistant';
import { DOCTOR_PREFERENCES, withDefaults } from '../config/preferences';
import {
  authorizedRecords,
  downloadableRecords,
  patientsOf,
  sharedHistories,
  type SharedHistoryEntry,
} from '../services/clinic/access';
import { useTheme } from '../hooks/useTheme';
import * as appointmentService from '../services/clinic/appointments';
import { getClinic, savePreferences, useSession } from '../services/clinic/clinicStore';
import { previewFile } from '../services/api';
import * as people from '../services/clinic/people';
import * as requestService from '../services/clinic/requests';
import type {
  Activity,
  Availability,
  ClinicDoctor,
  DoctorDetails,
  MedicalRecord,
  Notice,
  NoticeTopic,
  RecordRequest,
  SharePermission,
  VisitType,
} from '../types/clinic';
import type {
  AssistantMessage,
  DoctorPatient,
  DoctorPreferences,
  DoctorState,
  Visit,
} from '../types/doctor';
import { toDateKey } from '../utils/dates';
import { downloadRecord as download, recordFilePath } from '../utils/downloadRecord';
import { createId } from '../utils/id';

export type DoctorModal =
  | { kind: 'visit'; id: string }
  | { kind: 'book'; patientId?: string; date?: string }
  | { kind: 'reschedule'; id: string }
  | { kind: 'calendar' }
  | { kind: 'patient-form'; id: string }
  | { kind: 'record'; id: string }
  | { kind: 'request-records'; patientId: string; visitId?: string }
  | { kind: 'activity' }
  | { kind: 'tips' }
  | { kind: 'edit-profile' }
  | { kind: 'password'; field: 'current' | 'next' | 'confirm' }
  | {
      kind: 'confirm';
      title: string;
      message: string;
      confirmLabel: string;
      cancelLabel?: string;
      danger?: boolean;
      onConfirm: () => void;
    };

/** A record this doctor may open, with what the patient allows. */
export type SharedRecord = MedicalRecord & { permission: SharePermission };

type StatusChange = 'Rejected' | 'Cancelled' | 'Completed' | 'No-show';

/** Why something did not work, or null when it did. */
type Answer = Promise<string | null>;

interface DoctorStore extends DoctorState {
  /** The doctor's shared profile, which is also what patients see. */
  profile: ClinicDoctor;
  availability: Availability;
  /** My Patients: people with at least one appointment this doctor accepted. */
  patients: DoctorPatient[];
  /** Only records that are shared with this doctor right now. */
  records: SharedRecord[];
  /** Medical history by patient id, only while the patient shares it with this doctor. */
  histories: Map<string, SharedHistoryEntry[]>;
  visits: Visit[];
  /** Records this doctor asked patients for; see requestStatusOf for the status to show. */
  requests: RecordRequest[];
  askForRecords: (draft: requestService.RequestDraft) => Answer;
  cancelRecordRequest: (id: string) => Answer;
  activity: Activity[];
  notifications: Notice[];
  /** Also finds people who only asked for an appointment (without contact details or notes). */
  patientById: (id: string) => DoctorPatient | undefined;
  approveVisit: (id: string) => Answer;
  setVisitStatus: (id: string, status: StatusChange) => Answer;
  bookVisit: (booking: {
    patientId: string;
    date: string;
    time: string;
    type: VisitType;
    reason: string;
  }) => Answer;
  rescheduleVisit: (id: string, date: string, time: string) => Answer;
  saveNote: (
    patientId: string,
    changes: Partial<Pick<DoctorPatient, 'status' | 'conditions'>>,
  ) => Answer;
  /** The server checks the patient's permission again at the moment these are used. */
  loadFile: (recordId: string) => Promise<Blob | null>;
  downloadRecord: (record: MedicalRecord) => Promise<void>;
  getDownloadable: () => MedicalRecord[];
  saveAvailability: (availability: Availability) => Answer;
  /** Returns why the profile was not saved, or null. */
  saveProfile: (changes: Partial<DoctorDetails>) => Answer;
  setPreference: (key: keyof DoctorPreferences, value: boolean) => Answer;
  clearPreferences: () => Answer;
  markNotificationRead: (id: string) => Answer;
  markAllNotificationsRead: () => Answer;
  typing: boolean;
  /** Returns false (and sends nothing) while a reply is pending or there is nothing to send. */
  ask: (text: string, fileName?: string) => boolean;
  clearChat: () => void;
  modal: DoctorModal | null;
  openModal: (modal: DoctorModal) => void;
  closeModal: () => void;
  toasts: { id: number; text: string }[];
  notify: (text: string) => void;
  collapsed: boolean;
  toggleCollapsed: () => void;
  theme: 'light' | 'dark';
  setTheme: (theme: 'light' | 'dark') => void;
}

const DoctorContext = createContext<DoctorStore | null>(null);
const REPLY_DELAY_MS = 900;
let nextToast = 1;

/** Which preference switches a kind of notification off. */
const TOPIC_PREFERENCE: Record<NoticeTopic, keyof DoctorPreferences> = {
  appointment: 'appointmentReminders',
  record: 'recordAlerts',
  assistant: 'assistantNotifications',
};

const message = (from: AssistantMessage['from'], reply: Reply): AssistantMessage => ({
  id: createId('msg'),
  from,
  at: new Date().toISOString(),
  ...reply,
});

/** Everything the signed-in doctor sees and does. The data itself lives in services/clinic. */
export function DoctorProvider({ doctorId, children }: { doctorId: string; children: ReactNode }) {
  const { clinic, preferences: saved } = useSession();
  /** Only kept while the dashboard is open. */
  const [messages, setMessages] = useState<AssistantMessage[]>([]);
  const [modal, setModal] = useState<DoctorModal | null>(null);
  const [toasts, setToasts] = useState<DoctorStore['toasts']>([]);
  const [typing, setTyping] = useState(false);
  const [collapsed, setCollapsed] = useState(false);
  const [theme, setTheme] = useTheme();
  const replyTimer = useRef<number | null>(null);

  const notify = useCallback((text: string) => {
    const id = nextToast++;
    setToasts((list) => [...list, { id, text }]);
    window.setTimeout(() => setToasts((list) => list.filter((toast) => toast.id !== id)), 3200);
  }, []);

  const cancelReply = useCallback(() => {
    if (replyTimer.current !== null) window.clearTimeout(replyTimer.current);
    replyTimer.current = null;
    setTyping(false);
  }, []);
  useEffect(() => cancelReply, [cancelReply]);

  // Must keep the same identity between renders: Modal re-runs its focus handling when it changes.
  const closeModal = useCallback(() => setModal(null), []);

  // Appointments finish and permissions expire while a page is open, so look again every minute.
  const [minute, setMinute] = useState(0);
  useEffect(() => {
    const timer = window.setInterval(() => setMinute((count) => count + 1), 60000);
    return () => window.clearInterval(timer);
  }, []);

  /** Only what this doctor may see. Pages get nothing else, so they cannot show it by mistake. */
  const own = useMemo(() => {
    void minute;
    const since = patientsOf(clinic, doctorId);
    const visits = clinic.appointments.filter((visit) => visit.doctorId === doctorId);
    const notes = new Map(
      clinic.careNotes
        .filter((note) => note.doctorId === doctorId)
        .map((note) => [note.patientId, note]),
    );
    const known = new Map<string, DoctorPatient>();
    const asking = new Set(visits.map((visit) => visit.patientId));
    clinic.patients.forEach((person) => {
      const { id, pid, name, gender, dateOfBirth, photo } = person;
      const base = { id, pid, name, gender, dateOfBirth, ...(photo && { photo }) };
      const accepted = since.get(id);
      if (accepted) {
        const note = notes.get(id);
        known.set(id, {
          ...base,
          phone: person.phone,
          email: person.email,
          address: person.address,
          status: note?.status ?? 'Active',
          conditions: note?.conditions ?? [],
          summary: note?.summary ?? '',
          since: toDateKey(new Date(accepted)),
        });
      } else if (asking.has(id)) {
        known.set(id, {
          ...base,
          phone: '',
          email: '',
          address: '',
          status: 'Active',
          conditions: [],
          summary: '',
          since: '',
        });
      }
    });
    return {
      visits,
      patients: [...known.values()].filter((patient) => patient.since),
      patientById: (id: string) => known.get(id),
      records: authorizedRecords(clinic, doctorId).map<SharedRecord>(({ record, share }) => ({
        ...record,
        permission: share.permission,
      })),
      histories: sharedHistories(clinic, doctorId),
      requests: clinic.requests.filter((item) => item.doctorId === doctorId),
      activity: clinic.activity.filter((item) => item.doctorId === doctorId),
    };
  }, [clinic, doctorId, minute]);

  const preferences = useMemo(() => withDefaults(saved, DOCTOR_PREFERENCES), [saved]);
  const storePreferences = useCallback(
    async (next: DoctorPreferences) => {
      const problem = await savePreferences(next);
      if (problem) notify(problem);
      return problem;
    },
    [notify],
  );
  const notifications = useMemo(
    () =>
      clinic.notices.filter(
        (item) => item.userId === doctorId && preferences[TOPIC_PREFERENCE[item.topic]] !== false,
      ),
    [clinic, doctorId, preferences],
  );
  const profile = clinic.doctors.find((doctor) => doctor.id === doctorId)!;

  const actions = useMemo(
    () => ({
      approveVisit: appointmentService.acceptAppointment,
      setVisitStatus: appointmentService.setAppointmentStatus,
      bookVisit: appointmentService.bookForPatient,
      rescheduleVisit: appointmentService.rescheduleAppointment,
      askForRecords: requestService.askForRecords,
      cancelRecordRequest: requestService.cancelRecordRequest,
      saveNote: people.saveCareNote,
      loadFile: (recordId: string) => previewFile(recordFilePath('doctor', recordId)),
      getDownloadable: () => downloadableRecords(getClinic(), doctorId),
      saveAvailability: people.saveSchedule,
      saveProfile: (changes: Partial<DoctorDetails>) => people.saveProfile(changes),
      markNotificationRead: people.markNoticesRead,
      markAllNotificationsRead: () => people.markNoticesRead(),
    }),
    [doctorId],
  );

  const { patientById } = own;
  const downloadRecord = useCallback(
    async (record: MedicalRecord) => {
      const name = patientById(record.patientId)?.name ?? '';
      notify((await download('doctor', record, name)) ?? 'Record downloaded.');
    },
    [notify, patientById],
  );

  const ask = useCallback(
    (text: string, fileName?: string): boolean => {
      const clean = text.trim();
      if ((!clean && !fileName) || replyTimer.current !== null) return false;
      const previous = [...messages].reverse().find((item) => item.from === 'assistant');
      const answer = fileName ? summarizeUpload(fileName) : answerFor(clean, previous);
      const question = message('doctor', { text: clean || 'Summarize this report', fileName });
      setMessages((list) => [...list, question]);
      setTyping(true);
      replyTimer.current = window.setTimeout(() => {
        replyTimer.current = null;
        setTyping(false);
        setMessages((list) => [...list, message('assistant', answer)]);
      }, REPLY_DELAY_MS);
      return true;
    },
    [messages],
  );

  const value = useMemo<DoctorStore>(
    () => ({
      preferences,
      messages,
      ...own,
      ...actions,
      profile,
      availability: profile.schedule,
      notifications,
      downloadRecord,
      ask,
      setPreference: (key, on) => storePreferences({ ...preferences, [key]: on }),
      clearPreferences: () => {
        setTheme('light');
        return storePreferences(DOCTOR_PREFERENCES);
      },
      typing,
      clearChat: () => {
        cancelReply();
        setMessages([]);
      },
      modal,
      openModal: setModal,
      closeModal,
      toasts,
      notify,
      collapsed,
      toggleCollapsed: () => setCollapsed((current) => !current),
      theme,
      setTheme,
    }),
    [
      preferences,
      storePreferences,
      messages,
      own,
      actions,
      profile,
      notifications,
      downloadRecord,
      ask,
      typing,
      cancelReply,
      modal,
      closeModal,
      toasts,
      notify,
      collapsed,
      theme,
    ],
  );
  return <DoctorContext.Provider value={value}>{children}</DoctorContext.Provider>;
}

export function useDoctor(): DoctorStore {
  const store = useContext(DoctorContext);
  if (!store) throw new Error('useDoctor must be used inside <DoctorProvider>');
  return store;
}
