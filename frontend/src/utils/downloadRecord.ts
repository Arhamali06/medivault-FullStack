import { ApiError, requestFile } from '../services/api';
import type { MedicalRecord } from '../types/clinic';
import { showDay } from './dates';

function saveAs(blob: Blob, name: string): void {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = name;
  link.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/** A text summary for sample records, which have no file. */
function saveDetails(record: MedicalRecord, patient: string): void {
  const lines = [
    record.title,
    ...(patient ? [`Patient: ${patient}`] : []),
    `${record.provider} - ${showDay(record.recordDate)}`,
    '',
    record.summary,
    '',
    ...record.findings.map((finding) => `- ${finding}`),
  ];
  saveAs(
    new Blob([lines.join('\r\n')], { type: 'text/plain' }),
    `${record.title}.txt`.replace(/[\\/:*?"<>|]/g, ''),
  );
}

/** Address of a record's file. The server checks whether this person may open it. */
export const recordFilePath = (role: 'patient' | 'doctor', id: string): string =>
  `/${role}/records/${id}/file`;

/** Downloads a record. Resolves to the reason when that is not possible, or null. */
export async function downloadRecord(
  role: 'patient' | 'doctor',
  record: MedicalRecord,
  patient = '',
): Promise<string | null> {
  if (!record.uploaded) {
    saveDetails(record, patient);
    return null;
  }
  try {
    saveAs(await requestFile(`${recordFilePath(role, record.id)}?download=1`), record.fileName);
    return null;
  } catch (error) {
    return error instanceof ApiError ? error.message : 'The file could not be downloaded.';
  }
}
