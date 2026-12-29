import type { ClinicState, HistoryEntry, MedicalRecord, RecordShare } from '../../types/clinic';
import { MEDICAL_HISTORY, isShareActive } from '../../utils/careStatus';
import { getClinic } from './clinicStore';

/**
 * Who may see what. The server applies these rules and only sends what they allow; here they put the
 * data in the right place and take away what expires while a page is open.
 *
 * 1. My Patients = patients with at least one appointment this doctor accepted.
 * 2. Being someone's doctor gives no access to their records.
 * 3. A record may be opened when the patient shared that record with this doctor, the permission is
 *    still active, and the patient is one of the doctor's patients.
 * 4. The same goes for the medical history a patient keeps: it is shared separately from the records.
 */

/** Patient id -> day of the first accepted appointment, for every patient of a doctor. */
export function patientsOf(state: ClinicState, doctorId: string): Map<string, string> {
  const result = new Map<string, string>();
  state.appointments.forEach(({ doctorId: owner, patientId, acceptedAt }) => {
    if (owner !== doctorId || !acceptedAt) return;
    const known = result.get(patientId);
    if (!known || acceptedAt < known) result.set(patientId, acceptedAt);
  });
  return result;
}

export interface RecordAccess {
  record: MedicalRecord;
  share: RecordShare;
}

/** The permissions a doctor can use right now. */
function usableShares(state: ClinicState, doctorId: string): RecordShare[] {
  const patients = patientsOf(state, doctorId);
  return state.shares.filter(
    (share) => share.doctorId === doctorId && isShareActive(share) && patients.has(share.patientId),
  );
}

export type SharedHistoryEntry = HistoryEntry & { verifiedByName: string };

/** Patient id -> medical history, for patients who share it with this doctor right now. */
export function sharedHistories(
  state: ClinicState,
  doctorId: string,
): Map<string, SharedHistoryEntry[]> {
  const nameOf = (id: string) =>
    id && (state.doctors.find((doctor) => doctor.id === id)?.name ?? 'a doctor');
  return new Map(
    usableShares(state, doctorId)
      .filter((share) => share.recordIds.includes(MEDICAL_HISTORY))
      .map(({ patientId }) => [
        patientId,
        state.history
          .filter((entry) => entry.patientId === patientId)
          .map((entry) => ({ ...entry, verifiedByName: nameOf(entry.verifiedBy) })),
      ]),
  );
}

/** Everything a doctor may open right now. */
export function authorizedRecords(state: ClinicState, doctorId: string): RecordAccess[] {
  const shareOf = new Map<string, RecordShare>();
  usableShares(state, doctorId).forEach((share) =>
    share.recordIds.forEach((id) => shareOf.set(id, share)),
  );
  return state.records.flatMap((record) => {
    const share = shareOf.get(record.id);
    // The permission must come from the owner of the record.
    return share && share.patientId === record.patientId ? [{ record, share }] : [];
  });
}

/** Checks one record against the current data; null when the doctor may not open it. */
export const authorizeRecord = (doctorId: string, recordId: string): RecordAccess | null =>
  authorizedRecords(getClinic(), doctorId).find((item) => item.record.id === recordId) ?? null;

/** Records a doctor may download right now (viewing alone is not enough). */
export const downloadableRecords = (state: ClinicState, doctorId: string): MedicalRecord[] =>
  authorizedRecords(state, doctorId)
    .filter((item) => item.share.permission === 'View and Download')
    .map((item) => item.record);
