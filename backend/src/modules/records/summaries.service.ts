import type { Logger } from 'pino';
import { AiProblem, type AiService, type Passage } from '../../lib/aiService.ts';
import type { Database } from '../../lib/database.ts';
import { BUCKETS, type FileStorage } from '../../lib/storage.ts';
import { inTransaction, type Transaction } from '../../lib/transaction.ts';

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

/** Removed from every text before a language model sees it. */
export const privateWordsOf = (user: { name: string; email: string; phone: string }): string[] =>
  [user.name, user.email, user.phone].filter(Boolean);

const savePassages = (tx: Transaction, recordId: string, passages: Passage[]) =>
  tx.recordPassage.createMany({
    data: passages.map(({ text, embedding }, position) => ({
      recordId,
      position,
      text,
      embedding: Buffer.from(embedding, 'base64'),
    })),
  });

export function createSummaries(options: Options): Summaries {
  const { database, storage, logger, ai, pauses = [20_000, 60_000] } = options;

  /** The file and the words to remove from its text. Null = the record is gone or already done. */
  async function load(recordId: string, status: 'PROCESSING' | 'PROCESSED') {
    const record = await database.medicalRecord.findFirst({
      where: { id: recordId, status },
      select: {
        storageKey: true,
        patient: { select: { user: { select: { name: true, email: true, phone: true } } } },
      },
    });
    if (!record) return null;
    const file = record.storageKey && (await storage.read(BUCKETS.records, record.storageKey));
    if (!file) throw new AiProblem('NO_FILE');
    return { file, words: privateWordsOf(record.patient.user) };
  }

  async function patiently<T>(ask: () => Promise<T>): Promise<T> {
    for (let attempt = 0; ; attempt += 1) {
      try {
        return await ask();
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
    passages: Passage[] = [],
  ) =>
    inTransaction(database, async (tx) => {
      const { count } = await tx.medicalRecord.updateMany({
        where: { id, status: 'PROCESSING' },
        data,
      });
      if (count) await savePassages(tx, id, passages);
    });

  async function summarize(recordId: string): Promise<void> {
    try {
      const document = await load(recordId, 'PROCESSING');
      if (!document) return; // deleted in the meantime
      const result = await patiently(() => ai.summarize(document.file, document.words));
      await save(
        recordId,
        {
          status: 'PROCESSED',
          summary: result.is_complete ? result.summary : `${result.summary} ${ONLY_A_PART}`,
          findings: result.findings,
        },
        result.passages,
      );
    } catch (error) {
      const code = error instanceof AiProblem ? error.code : 'UNEXPECTED';
      if (code === 'UNEXPECTED') logger.error({ err: error, recordId }, 'A summary failed');
      else logger.warn({ code, recordId }, 'A summary was not written');
      await save(recordId, { status: 'FAILED', summary: REASONS[code] ?? UNKNOWN, findings: [] });
    }
  }

  /** For a record that was summarized before the assistant existed. Tried again at the next start. */
  async function addPassages(recordId: string): Promise<void> {
    try {
      const document = await load(recordId, 'PROCESSED');
      if (!document) return;
      const found = await patiently(() => ai.passages(document.file, document.words));
      await inTransaction(database, async (tx) => {
        const where = { id: recordId, status: 'PROCESSED' as const, passages: { none: {} } };
        if (await tx.medicalRecord.count({ where })) await savePassages(tx, recordId, found);
      });
    } catch (error) {
      if (!(error instanceof AiProblem)) throw error;
      logger.warn({ code: error.code, recordId }, 'A record was not prepared for the assistant');
    }
  }

  const waiting = new Set<string>();
  let line: Promise<void> = Promise.resolve();
  const add = (recordId: string, work: (id: string) => Promise<void>): void => {
    if (waiting.has(recordId)) return;
    waiting.add(recordId);
    line = line
      .then(() => {
        waiting.delete(recordId);
        return work(recordId);
      })
      // The database could not be reached: the record stays "Processing" until the next start.
      .catch((error: unknown) => logger.error({ err: error, recordId }, 'A summary was not saved'));
  };

  const start = (recordId: string): void => add(recordId, summarize);

  return {
    start,
    async resume() {
      const unfinished = await database.medicalRecord.findMany({
        where: { status: 'PROCESSING', storageKey: { not: null } },
        select: { id: true },
        orderBy: { uploadedAt: 'asc' },
      });
      unfinished.forEach(({ id }) => start(id));
      const unprepared = await database.medicalRecord.findMany({
        where: { status: 'PROCESSED', storageKey: { not: null }, passages: { none: {} } },
        select: { id: true },
        orderBy: { uploadedAt: 'desc' },
      });
      unprepared.forEach(({ id }) => add(id, addPassages));
    },
    idle: () => line,
  };
}
