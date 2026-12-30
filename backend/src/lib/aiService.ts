import { z } from 'zod';
import type { Env } from '../config/env.ts';
import { RecordCategory } from '../generated/prisma/enums.ts';

/** What the rules of the AI service found on a document. Null = not sure. */
const suggestion = z.object({
  title: z.string().max(200).nullable(),
  category: z.enum(RecordCategory).nullable(),
  record_date: z.iso.date().nullable(),
  provider: z.string().max(200).nullable(),
});
export type Suggestion = z.infer<typeof suggestion>;

const passage = z.object({
  text: z.string().min(1).max(5000),
  /** What the text means, as numbers. Base64. */
  embedding: z.base64(),
});
const passages = z.object({ passages: z.array(passage).max(100) });
export type Passage = z.infer<typeof passage>;

const summary = passages.extend({
  summary: z.string().min(1).max(4000),
  findings: z.array(z.string().max(1000)).max(50),
  /** False when the document was too long to use all of it. */
  is_complete: z.boolean(),
});
export type Summary = z.infer<typeof summary>;

const reply = z.object({
  /** Empty when the answer is not in the records. */
  parts: z.array(
    z.object({
      text: z.string().min(1).max(1000),
      /** Ids of the records it comes from. Empty = general information. */
      sources: z.array(z.string()),
    }),
  ),
});
export type Reply = z.infer<typeof reply>;

/** What the assistant may read. The backend decides that; the AI service knows nobody. */
export interface Source {
  id: string;
  title: string;
  category: string;
  record_date: string | null;
  overview: string;
  passages: Passage[];
}
export interface Question {
  question: string;
  /** Earlier questions of the same chat. */
  previous: string[];
  audience: 'patient' | 'doctor';
  private_words: string[];
  sources: Source[];
}

/** Why there is no suggestion. Never holds anything of the document. */
export class AiProblem extends Error {
  readonly code: string;
  constructor(code: string) {
    super(`The AI service did not read a file: ${code}`);
    this.name = 'AiProblem';
    this.code = code;
  }
}

export interface AiService {
  suggest(file: Buffer): Promise<Suggestion>;
  /** `privateWords`, such as the name of the patient, are removed before a language model sees the text. */
  summarize(file: Buffer, privateWords: string[]): Promise<Summary>;
  /** Only the passages, for a record that was summarized before the assistant existed. */
  passages(file: Buffer, privateWords: string[]): Promise<Passage[]>;
  ask(question: Question): Promise<Reply>;
}

/** A page of a scan takes about 8 seconds, twice that when it has to be turned, and others may wait. */
const PATIENCE = { suggest: 60_000, summarize: 6 * 60_000, passages: 6 * 60_000, ask: 60_000 }; // a summary reads up to 20 pages

/** ai-service/ of this project. It only answers with the right key and does not keep the file. */
export function aiServiceAt(url: string, key: string, patience = PATIENCE): AiService {
  async function send<T>(
    path: keyof typeof PATIENCE,
    content: Buffer | Question,
    shape: z.ZodType<T>,
    headers: Record<string, string> = {},
  ): Promise<T> {
    const isFile = Buffer.isBuffer(content);
    let response: Response;
    let answer: unknown;
    try {
      response = await fetch(new URL(`/${path}`, url), {
        method: 'POST',
        headers: {
          'X-Service-Key': key,
          'Content-Type': isFile ? 'application/octet-stream' : 'application/json',
          ...headers,
        },
        body: isFile ? new Uint8Array(content) : JSON.stringify(content),
        redirect: 'error', // the file and the key never go to another address
        signal: AbortSignal.timeout(patience[path]),
      });
      answer = await response.json().catch(() => null);
    } catch (error) {
      throw new AiProblem((error as Error).name === 'TimeoutError' ? 'TIMEOUT' : 'NOT_REACHED');
    }
    if (!response.ok) {
      const code = (answer as { error?: { code?: unknown } } | null)?.error?.code;
      throw new AiProblem(typeof code === 'string' ? code : `STATUS_${response.status}`);
    }
    const result = shape.safeParse(answer);
    if (!result.success) throw new AiProblem('STRANGE_ANSWER');
    return result.data;
  }
  const without = (words: string[]) => ({
    'X-Private-Words': Buffer.from(JSON.stringify(words)).toString('base64'),
  });
  return {
    suggest: (file) => send('suggest', file, suggestion),
    summarize: (file, privateWords) => send('summarize', file, summary, without(privateWords)),
    passages: async (file, privateWords) =>
      (await send('passages', file, passages, without(privateWords))).passages,
    ask: (question) => send('ask', question, reply),
  };
}

/** The AI service of the settings, or null when it is not set up: then patients type everything. */
export const aiServiceFrom = (env: Env): AiService | null =>
  env.AI_SERVICE_URL && env.AI_SERVICE_KEY
    ? aiServiceAt(env.AI_SERVICE_URL, env.AI_SERVICE_KEY)
    : null;
