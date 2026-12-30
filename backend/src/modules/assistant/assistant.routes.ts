import { Router } from 'express';
import { z } from 'zod';
import { AiProblem, type Source } from '../../lib/aiService.ts';
import type { Context } from '../../lib/context.ts';
import type { Database } from '../../lib/database.ts';
import { Events } from '../../lib/events.ts';
import { HttpError } from '../../lib/httpError.ts';
import { CATEGORY, HISTORY_KIND } from '../../lib/labels.ts';
import * as rules from '../../lib/rules.ts';
import { dayKey } from '../../lib/time.ts';
import { currentUser } from '../../middleware/access.ts';
import { privateWordsOf } from '../records/summaries.service.ts';
import { usableBy } from '../sharing/access.service.ts';

/**
 * The assistant answers from records only. Which ones is decided here for every single question: a
 * patient's own, or those a patient shares with the doctor right now. Questions are not saved.
 */

const MAX_RECORDS = 200;
const HISTORY = 'medical-history';

const text = z.string().trim().min(1, 'Write a question.').max(500, 'The question is too long.');
const question = z.object({ question: text, previous: z.array(text).max(2).default([]) });
const aboutPatient = question.extend({ patientId: rules.id });

const NOT_SHARED = 'This patient does not share records with you (any more).';

/** Records with a summary: only for those did the patient agree that a language model reads them. */
async function sourcesOf(
  database: Database,
  patientId: string,
  { recordIds, history }: { recordIds?: string[]; history: boolean },
) {
  const where = { patientId, ...(recordIds && { id: { in: recordIds } }) };
  const [records, unread, entries] = await Promise.all([
    database.medicalRecord.findMany({
      where: { ...where, status: 'PROCESSED' },
      include: { passages: { orderBy: { position: 'asc' } } },
      orderBy: { recordDate: 'desc' },
      take: MAX_RECORDS,
    }),
    database.medicalRecord.count({ where: { ...where, status: { not: 'PROCESSED' } } }),
    history ? database.historyEntry.findMany({ where: { patientId }, orderBy: { id: 'asc' } }) : [],
  ]);
  const sources: Source[] = records.map((record) => ({
    id: record.id,
    title: record.title,
    category: CATEGORY[record.category],
    record_date: dayKey(record.recordDate),
    overview: [record.summary, ...record.findings].filter(Boolean).join('\n'),
    passages: record.passages.map((passage) => ({
      text: passage.text,
      embedding: Buffer.from(passage.embedding).toString('base64'),
    })),
  }));
  if (entries.length) {
    sources.push({
      id: HISTORY,
      title: 'Medical history written by the patient',
      category: 'Medical History',
      record_date: null,
      overview: entries
        .map(({ kind, title, detail }) =>
          [`${HISTORY_KIND[kind]}: ${title}`, detail].filter(Boolean).join('. '),
        )
        .join('\n'),
      passages: [],
    });
  }
  return { sources, unread };
}

const PROBLEMS: Record<string, string> = {
  LLM_BUSY: 'The assistant is busy. Wait a minute and ask again.',
  BUSY: 'The assistant is busy. Wait a minute and ask again.',
  UNSURE: 'No reliable answer was found. Ask in another way, or open the record itself.',
  LLM_OFF: 'The assistant is not set up yet.',
  SEARCH_OFF: 'The assistant is not set up yet.',
};

async function askAbout(
  { database, ai, logger }: Context,
  patientId: string,
  audience: 'patient' | 'doctor',
  input: z.infer<typeof question>,
  allowed: { recordIds?: string[]; history: boolean },
) {
  if (!ai) throw new HttpError(503, 'AI_OFF', 'The assistant is not set up yet.');
  const user = await database.user.findUniqueOrThrow({ where: { id: patientId } });
  if ((user.preferences as { assistantAccess?: unknown }).assistantAccess === false) {
    throw new HttpError(
      403,
      'SWITCHED_OFF',
      audience === 'patient'
        ? 'You do not allow the assistant to use your records. You can change this in Settings.'
        : 'This patient does not allow the assistant to use their records.',
    );
  }
  const { sources, unread } = await sourcesOf(database, patientId, allowed);
  try {
    const { parts } = await ai.ask({
      question: input.question,
      previous: input.previous,
      audience,
      private_words: privateWordsOf(user),
      sources,
    });
    const known = new Map(sources.map((source) => [source.id, source]));
    return {
      parts: parts.map((part) => ({
        text: part.text,
        sources: part.sources.flatMap((id) => {
          const source = known.get(id);
          if (!source) return [];
          if (id === HISTORY) return [{ recordId: '', title: 'Medical history', date: '' }];
          return [{ recordId: id, title: source.title, date: source.record_date ?? '' }];
        }),
      })),
      /** How many records there are, and how many of them it could not read. */
      read: sources.length,
      unread,
    };
  } catch (error) {
    if (!(error instanceof AiProblem)) throw error;
    logger.warn({ code: error.code }, 'The assistant did not answer');
    throw new HttpError(
      503,
      'AI_UNAVAILABLE',
      PROBLEMS[error.code] ?? 'The assistant could not answer just now. Try again later.',
    );
  }
}

export function patientAssistant(context: Context): Router {
  const router = Router();
  router.post('/', async (req, res) => {
    const input = rules.parse(question, req.body);
    res.json(await askAbout(context, currentUser(res).id, 'patient', input, { history: true }));
  });
  return router;
}

export function doctorAssistant(context: Context): Router {
  const { database } = context;
  const router = Router();
  router.post('/', async (req, res) => {
    const doctor = currentUser(res);
    const input = rules.parse(aboutPatient, req.body);
    const { patientId } = input;
    const shared = async () => {
      const shares = await database.recordShare.findMany({
        where: { ...usableBy(doctor.id), patientId },
        select: { includesHistory: true, records: { select: { recordId: true } } },
      });
      if (!shares.length) throw new HttpError(403, 'NOT_SHARED', NOT_SHARED);
      return {
        recordIds: [
          ...new Set(shares.flatMap(({ records }) => records.map(({ recordId }) => recordId))),
        ],
        history: shares.some(({ includesHistory }) => includesHistory),
      };
    };
    const before = await shared();
    const own = await database.user.findUniqueOrThrow({ where: { id: doctor.id } });
    if ((own.preferences as { assistantUsesRecords?: unknown }).assistantUsesRecords === false) {
      throw new HttpError(
        403,
        'SWITCHED_OFF',
        'You do not allow the assistant to use records. You can change this in Account Settings.',
      );
    }
    const answer = await askAbout(context, patientId, 'doctor', input, before);
    // The patient may have ended the access while the answer was being written.
    const after = await shared();
    if (
      before.recordIds.some((id) => !after.recordIds.includes(id)) ||
      (before.history && !after.history)
    ) {
      throw new HttpError(403, 'NOT_SHARED', 'The access to these records changed. Ask again.');
    }
    const patient = await database.user.findUniqueOrThrow({ where: { id: patientId } });
    await new Events()
      .audit(
        'RECORD_OPENED',
        `${doctor.name} asked the assistant about the shared records of ${patient.name}.`,
        doctor.id,
        patientId,
      )
      .save(database);
    res.json(answer);
  });
  return router;
}
