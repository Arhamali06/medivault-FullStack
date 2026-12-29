import { Prisma } from '../generated/prisma/client.ts';
import type { Database } from './database.ts';

export type Transaction = Prisma.TransactionClient;

/** All changes of one action are saved together, or none of them. */
export const inTransaction = <T>(
  database: Database,
  action: (tx: Transaction) => Promise<T>,
): Promise<T> => database.$transaction(action, { maxWait: 10_000, timeout: 20_000 });

/**
 * Makes actions about the same patient (sharing, revoking, booking) wait for each other, so a check
 * can never be out of date when the change after it is saved.
 */
export async function lockPatient(tx: Transaction, patientId: string): Promise<void> {
  await tx.$queryRaw`SELECT "id" FROM "Patient" WHERE "id" = ${patientId} FOR UPDATE`;
}

export async function lockDoctor(tx: Transaction, doctorId: string): Promise<void> {
  await tx.$queryRaw`SELECT "id" FROM "Doctor" WHERE "id" = ${doctorId} FOR UPDATE`;
}

/** True when the database refused a change because of the rule or unique column with this name. */
export function violates(error: unknown, name: string): boolean {
  if (!(error instanceof Error)) return false;
  const meta = 'meta' in error ? JSON.stringify(error.meta) : '';
  return error.message.includes(name) || meta.includes(name);
}
