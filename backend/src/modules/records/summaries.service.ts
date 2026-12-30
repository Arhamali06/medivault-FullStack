import type { Logger } from 'pino';
import { AiProblem, type AiService } from '../../lib/aiService.ts';
import type { Database } from '../../lib/database.ts';
import { BUCKETS, type FileStorage } from '../../lib/storage.ts';

/**
 * Writes the summaries of uploaded records after the upload, one after the other, because reading a
 * scan uses the whole processor. The status of the record is the list of what is still to do: a record
 * that was being processed when the server stopped is picked up again at the next start.
 */
export interface Summaries {
  /** The record must already have the status PROCESSING. */
  start(recordId: string): void;
  /** Continues what an earlier run did not finish. */
  resume(): Promise<void>;
  /** When everything that was started is done. */
  idle(): Promise<void>;
}

interface Options {
  database: Database;
  storage: FileStorage;
  logger: Logger;
  ai: AiService;
  /** How long to wait before trying again when a service is busy. */
  pauses?: number[];
}

const WORTH_ANOTHER_TRY = ['BUSY', 'LLM_BUSY', 'NOT_REACHED'];

/** What the patient reads when there is no summary. Other reasons only go to the log. */
const REASONS: Record<string, string> = {
  NO_TEXT: 'No text was found on this document, for example because it is an X-ray picture.',
  UNCLEAR: 'The medical part of this document was not recognised, so it was not summarized.',
  PASSWORD: 'This PDF is protected with a password, so it could not be read.',
  DAMAGED: 'This file could not be opened. Check that it is not damaged.',
  TOO_LARGE: 'This picture is too large to read.',
  LLM_OFF: 'Summaries are not set up yet.',
  LLM_BUSY: 'The summary service is busy. Try again in a few minutes.',
};
const UNKNOWN = 'The summary could not be written. Try again later.';
const ONLY_A_PART = 'This document is long, so only its first part was summarized.';

export function createSummaries(options: Options): Summaries {
  const { database, storage, logger, ai, pauses = [20_000, 60_000] } = options;

  async function write(recordId: string) {
    const record = await database.medicalRecord.findFirst({
      where: { id: recordId, status: 'PROCESSING' },
      select: {
        storageKey: true,
        patient: { select: { user: { select: { name: true, email: true, phone: true } } } },
      },
    });
    if (!record) return null; // deleted in the meantime
    const file = record.storageKey && (await storage.read(BUCKETS.records, record.storageKey));
    if (!file) throw new AiProblem('NO_FILE');
    const { name, email, phone } = record.patient.user;
    for (let attempt = 0; ; attempt += 1) {
      try {
        return await ai.summarize(file, [name, email, phone].filter(Boolean));
      } catch (error) {
        const pause = pauses[attempt];
        const mayTryAgain = error instanceof AiProblem && WORTH_ANOTHER_TRY.includes(error.code);
        if (!mayTryAgain || pause === undefined) throw error;
        await new Promise((done) => setTimeout(done, pause).unref());
      }
    }
  }

  /** Only while it is still being processed, so nothing newer is ever replaced. */
  const save = (
    id: string,
    data: { status: 'PROCESSED' | 'FAILED'; summary: string; findings: string[] },
  ) => database.medicalRecord.updateMany({ where: { id, status: 'PROCESSING' }, data });

  async function process(recordId: string): Promise<void> {
    try {
      const result = await write(recordId);
      if (!result) return;
      await save(recordId, {
        status: 'PROCESSED',
        summary: result.is_complete ? result.summary : `${result.summary} ${ONLY_A_PART}`,
        findings: result.findings,
      });
    } catch (error) {
      const code = error instanceof AiProblem ? error.code : 'UNEXPECTED';
      if (code === 'UNEXPECTED') logger.error({ err: error, recordId }, 'A summary failed');
      else logger.warn({ code, recordId }, 'A summary was not written');
      await save(recordId, { status: 'FAILED', summary: REASONS[code] ?? UNKNOWN, findings: [] });
    }
  }

  const waiting = new Set<string>();
  let line: Promise<void> = Promise.resolve();
  const start = (recordId: string): void => {
    if (waiting.has(recordId)) return;
    waiting.add(recordId);
    line = line
      .then(() => {
        waiting.delete(recordId);
        return process(recordId);
      })
      // The database could not be reached: the record stays "Processing" until the next start.
      .catch((error: unknown) => logger.error({ err: error, recordId }, 'A summary was not saved'));
  };

  return {
    start,
    async resume() {
      const unfinished = await database.medicalRecord.findMany({
        where: { status: 'PROCESSING', storageKey: { not: null } },
        select: { id: true },
        orderBy: { uploadedAt: 'asc' },
      });
      unfinished.forEach(({ id }) => start(id));
    },
    idle: () => line,
  };
}
