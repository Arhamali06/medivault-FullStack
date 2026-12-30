import { useSyncExternalStore } from 'react';
import type { AdminProfile } from '../../types/admin';
import type { ClinicState } from '../../types/clinic';
import { ApiError, isSessionOver, request, setApiUser, type RequestOptions } from '../api';

/**
 * What the server lets the signed-in person see, kept in memory while the dashboard is open. Nothing
 * medical is saved in the browser. Every change goes to the server first, which checks it; then the
 * data is loaded again.
 */

interface Session {
  clinic: ClinicState;
  preferences: Record<string, unknown>;
  /** False for somebody who only signs in with Google. */
  hasPassword: boolean;
  /** False when the server has no AI service, so summaries and the assistant are not offered. */
  hasAi: boolean;
  /** Name, contact details and photo of the account itself. */
  profile: AdminProfile;
}

const REFRESH_MS = 60_000;
/** While a summary is being written, so its label changes soon after. */
const PROCESSING_MS = 5_000;

let session: Session | null = null;
let problem = '';
/** Counts up with every load and change, so a slow, older answer never replaces a newer one. */
let version = 0;
let changesRunning = 0;
let onEnd: (message: string) => void = () => {};
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((listener) => listener());

/** Tells who has to know that the server ended the session (AuthContext). */
export const onSessionEnd = (listener: (message: string) => void): void => {
  onEnd = listener;
};
const end = (error: ApiError): void =>
  onEnd(error.status === 401 ? 'Your session has ended. Please sign in again.' : error.message);

/** The new data, but with the old objects wherever nothing changed, so open forms are not disturbed. */
function reuse<T>(old: T, next: T): T {
  if (old === next || typeof old !== 'object' || typeof next !== 'object' || !old || !next) {
    return next;
  }
  if (Array.isArray(old) !== Array.isArray(next)) return next;
  const before = old as Record<string, unknown>;
  const after = next as Record<string, unknown>;
  const keys = Object.keys(after);
  let same = keys.length === Object.keys(before).length;
  for (const key of keys) {
    after[key] = reuse(before[key], after[key]);
    same &&= key in before && after[key] === before[key];
  }
  return same ? old : next;
}

/** Loads the data again. Pages only change when something in it did. */
export async function refreshClinic(): Promise<void> {
  const mine = ++version;
  try {
    const answer = await request<Session>('/clinic');
    if (mine !== version) return;
    problem = '';
    const next = session ? reuse(session, answer) : answer;
    if (next === session) return;
    session = next;
    emit();
  } catch (error) {
    if (mine !== version) return;
    if (isSessionOver(error)) end(error);
    else if (!session) {
      problem = error instanceof ApiError ? error.message : 'The dashboard could not be loaded.';
      emit();
    }
    // With data on the screen a failed refresh is not worth a message: it is tried again soon.
  }
}

/** Starts the dashboard of this person. Returns what to call when it closes. */
export function openClinic(userId: string): () => void {
  setApiUser(userId);
  const look = () => {
    if (document.visibilityState === 'visible' && changesRunning === 0) void refreshClinic();
  };
  void refreshClinic();
  const timer = window.setInterval(look, REFRESH_MS);
  const soon = window.setInterval(() => {
    if (session?.clinic.records.some(({ status }) => status === 'Processing')) look();
  }, PROCESSING_MS);
  document.addEventListener('visibilitychange', look);
  return () => {
    window.clearInterval(timer);
    window.clearInterval(soon);
    document.removeEventListener('visibilitychange', look);
    setApiUser('');
    version += 1;
    session = null;
    problem = '';
  };
}

/** Changes what is on the screen before the server has answered. */
function patch(change: (current: Session) => Session): void {
  if (!session) return;
  version += 1;
  session = change(session);
  emit();
}

export type Result<T> = { data: T; error: null } | { data: null; error: string };
interface ChangeOptions extends RequestOptions {
  /** For small things such as a switch: shows the change at once. */
  show?: (clinic: ClinicState) => ClinicState;
  /** False when more changes follow and the caller loads the data afterwards. */
  refresh?: boolean;
}

/** Changes that wait for an answer. A second click on the same button joins the first. */
const running = new Map<string, Promise<Result<unknown>>>();

async function send<T>(path: string, { show, refresh = true, ...options }: ChangeOptions) {
  changesRunning += 1;
  document.documentElement.classList.add('is-saving');
  if (show) patch((current) => ({ ...current, clinic: show(current.clinic) }));
  let result: Result<T>;
  try {
    result = { data: await request<T>(path, options), error: null };
  } catch (error) {
    if (isSessionOver(error)) end(error);
    result = {
      data: null,
      error: error instanceof ApiError ? error.message : 'Something went wrong. Please try again.',
    };
  }
  changesRunning -= 1;
  if (changesRunning === 0) {
    document.documentElement.classList.remove('is-saving');
    // Also after an error: the data here may have been out of date.
    if (refresh && session) await refreshClinic();
  }
  return result;
}

/** Asks the server for a change and loads the new data. */
export function change<T>(path: string, options: ChangeOptions = {}): Promise<Result<T>> {
  const { method = 'POST', body } = options;
  const start = () => send<T>(path, { ...options, method });
  if (body instanceof FormData) return start();
  const key = `${method} ${path} ${JSON.stringify(body ?? null)}`;
  const same = running.get(key) as Promise<Result<T>> | undefined;
  if (same) return same;
  const started = start().finally(() => running.delete(key));
  running.set(key, started);
  return started;
}

/** Like `change`, for callers that only need to know why it did not work (null = it did). */
export const act = async (path: string, options?: ChangeOptions): Promise<string | null> =>
  (await change(path, options)).error;

/** One after the other, so the last switch somebody touched is also the last one saved. */
let lastSave: Promise<unknown> = Promise.resolve();
export function savePreferences(preferences: object): Promise<string | null> {
  patch((current) => ({ ...current, preferences: { ...preferences } }));
  const save = lastSave.then(() =>
    act('/account/preferences', { method: 'PUT', body: preferences }),
  );
  lastSave = save;
  return save;
}

/** The current data, for actions and checks. */
export const getClinic = (): ClinicState => session!.clinic;

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
};

/** Whether the dashboard can be shown; `problem` says why not. */
export const useClinicStatus = (): 'loading' | 'ready' | 'failed' =>
  useSyncExternalStore(subscribe, () => (session ? 'ready' : problem ? 'failed' : 'loading'));
export const clinicProblem = (): string => problem;

/** The data for a component of a dashboard, which is only shown once it is there. */
export const useSession = (): Session => useSyncExternalStore(subscribe, () => session!);
export const useClinic = (): ClinicState => useSession().clinic;
