import type { Logger } from 'pino';
import type { Access } from '../middleware/access.ts';
import type { AiService } from './aiService.ts';
import type { Summaries } from '../modules/records/summaries.service.ts';
import type { Database } from './database.ts';
import type { Mailer } from './email.ts';
import type { Bucket, FileStorage } from './storage.ts';

/** What the modules need to do their work. */
export interface Context {
  database: Database;
  storage: FileStorage;
  access: Access;
  logger: Logger;
  /** Null = email is not set up, so nobody can sign up. */
  mailer: Mailer | null;
  /** Null = not set up, so nothing is suggested. */
  ai: AiService | null;
  /** Null together with `ai`. */
  summaries: Summaries | null;
}

/**
 * Deletes files that no row of the database points at any more. The row is always deleted first, so a
 * failure here leaves a file nobody can open, never a record without its file.
 */
export async function discardFiles(
  { storage, logger }: Pick<Context, 'storage' | 'logger'>,
  bucket: Bucket,
  keys: (string | null)[],
): Promise<void> {
  const present = keys.filter((key): key is string => Boolean(key));
  try {
    await storage.remove(bucket, present);
  } catch (error) {
    logger.error({ err: error, bucket, keys: present }, 'Files are left in the storage');
  }
}
