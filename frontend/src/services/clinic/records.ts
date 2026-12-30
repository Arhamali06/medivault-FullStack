import type { MedicalRecord, SharePermission } from '../../types/clinic';
import { todayKey } from '../../utils/dates';
import { ApiError, request } from '../api';
import { act, change } from './clinicStore';

/** A patient's own records and the permissions they give. */

export type RecordDetails = Pick<
  MedicalRecord,
  'title' | 'provider' | 'category' | 'recordDate' | 'description'
>;

export function detailsProblem(details: Omit<RecordDetails, 'provider'>): string | null {
  if (!details.title.trim()) return 'Enter a title for the record.';
  if (!details.category) return 'Choose a category.';
  if (!details.recordDate || details.recordDate > todayKey()) {
    return 'Choose a record date that is not in the future.';
  }
  return null;
}

const MAX_FILE_SIZE = 10 * 1024 * 1024;

export function fileProblem(file: File): string | null {
  const ext = file.name.split('.').pop()?.toLowerCase() ?? '';
  if (!['pdf', 'jpg', 'jpeg', 'png'].includes(ext)) return 'use PDF, JPG, or PNG files.';
  if (file.size === 0) return 'this file is empty.';
  return file.size > MAX_FILE_SIZE ? 'the maximum file size is 10 MB.' : null;
}

/** What the server found on a document. Empty where it is not sure. */
export type SuggestedDetails = Omit<RecordDetails, 'description'>;

/**
 * Asks what a file is about, without saving it. Returns text when it could not be read, and null when
 * the server does not offer this.
 */
export async function suggestDetails(file: File): Promise<SuggestedDetails | string | null> {
  const form = new FormData();
  form.append('file', file);
  try {
    return await request<SuggestedDetails>('/patient/records/suggestions', {
      method: 'POST',
      body: form,
    });
  } catch (error) {
    if (!(error instanceof ApiError)) return 'The document could not be read.';
    return error.code === 'AI_OFF' ? null : error.message;
  }
}

/** Sends one file with its details. The caller loads the data after the last one. */
export function uploadRecord(file: File, details: RecordDetails, summarize: boolean) {
  const form = new FormData();
  Object.entries(details).forEach(([key, value]) => form.append(key, value));
  form.append('summarize', summarize ? 'yes' : 'no');
  form.append('file', file);
  return act('/patient/records', { body: form, refresh: false });
}

export const updateRecord = (id: string, details: RecordDetails) =>
  act(`/patient/records/${id}`, { method: 'PATCH', body: details });

/** Starts the summary of a record that has none. It is written in the background. */
export const summarizeRecord = (id: string) => act(`/patient/records/${id}/summary`);

/** Deletes the record, its file and the access anybody had to it. */
export const removeRecord = (id: string) => act(`/patient/records/${id}`, { method: 'DELETE' });

export interface ShareResult {
  /** Set when nothing was shared. */
  error: string | null;
  /** True when exactly these records were already shared and only the settings changed. */
  updated: boolean;
}

export async function shareRecords(request: {
  doctorId: string;
  recordIds: string[];
  permission: SharePermission;
  expiresAt: string;
  /** Set when this answers a doctor's record request. */
  requestId?: string;
}): Promise<ShareResult> {
  const { data, error } = await change<{ updated: boolean }>('/patient/shares', { body: request });
  return { error, updated: data?.updated ?? false };
}

/** Ends access at once: for the whole share, or for one record of it. */
export const revokeShare = (id: string, recordId?: string) =>
  act(`/patient/shares/${id}/revoke`, { body: { recordId } });

/** "Clear all data" of a patient. */
export const clearPatientData = () => act('/patient/data', { method: 'DELETE' });
