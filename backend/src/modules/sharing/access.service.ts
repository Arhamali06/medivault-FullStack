import type { Prisma } from '../../generated/prisma/client.ts';
import type { Database } from '../../lib/database.ts';
import { toDay, todayKey } from '../../lib/time.ts';

/**
 * Who may see what. These are the only rules:
 *
 * 1. My Patients = patients with at least one appointment this doctor accepted.
 * 2. Being someone's doctor gives no access to their records.
 * 3. A record may be opened when the patient shared that record with this doctor, the permission has
 *    not ended or expired, and the patient is one of the doctor's patients.
 * 4. The same goes for the medical history a patient keeps: it is shared separately.
 */

/** Permissions that have not ended. A share stays usable through its last day. */
export const activeShare = (): Prisma.RecordShareWhereInput => ({
  revokedAt: null,
  expiresOn: { gte: toDay(todayKey()) },
});

/** The permissions a doctor can use right now. */
export const usableBy = (doctorId: string): Prisma.RecordShareWhereInput => ({
  ...activeShare(),
  doctorId,
  patient: { appointments: { some: { doctorId, acceptedAt: { not: null } } } },
});

/** One record, only if this doctor may open it right now. Asked again for every single file. */
export async function recordForDoctor(database: Database, doctorId: string, recordId: string) {
  const shared = await database.sharedRecord.findFirst({
    where: { recordId, share: usableBy(doctorId) },
    orderBy: { share: { createdAt: 'desc' } },
    include: {
      share: { select: { permission: true } },
      record: { include: { patient: { select: { user: { select: { name: true } } } } } },
    },
  });
  return (
    shared && {
      record: shared.record,
      patientName: shared.record.patient.user.name,
      mayDownload: shared.share.permission === 'VIEW_AND_DOWNLOAD',
    }
  );
}
