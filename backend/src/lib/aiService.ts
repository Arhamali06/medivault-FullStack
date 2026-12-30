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

const summary = z.object({
  summary: z.string().min(1).max(4000),
  findings: z.array(z.string().max(1000)).max(50),
  /** False when the document was too long to use all of it. */
  is_complete: z.boolean(),
});
export type Summary = z.infer<typeof summary>;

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
}

/** A page of a scan takes about 8 seconds, twice that when it has to be turned, and others may wait. */
const PATIENCE = { suggest: 60_000, summarize: 6 * 60_000 }; // a summary reads up to 20 pages

/** ai-service/ of this project. It only answers with the right key and does not keep the file. */
export function aiServiceAt(url: string, key: string, patience = PATIENCE): AiService {
  async function send<T>(
    path: 'suggest' | 'summarize',
    file: Buffer,
    shape: z.ZodType<T>,
    headers: Record<string, string> = {},
  ): Promise<T> {
    let response: Response;
    let answer: unknown;
    try {
      response = await fetch(new URL(`/${path}`, url), {
        method: 'POST',
        headers: { 'X-Service-Key': key, 'Content-Type': 'application/octet-stream', ...headers },
        body: new Uint8Array(file),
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
  return {
    suggest: (file) => send('suggest', file, suggestion),
    summarize: (file, privateWords) =>
      send('summarize', file, summary, {
        'X-Private-Words': Buffer.from(JSON.stringify(privateWords)).toString('base64'),
      }),
  };
}

/** The AI service of the settings, or null when it is not set up: then patients type everything. */
export const aiServiceFrom = (env: Env): AiService | null =>
  env.AI_SERVICE_URL && env.AI_SERVICE_KEY
    ? aiServiceAt(env.AI_SERVICE_URL, env.AI_SERVICE_KEY)
    : null;
