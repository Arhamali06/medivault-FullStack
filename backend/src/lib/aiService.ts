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
}

/** A page of a scan takes about 8 seconds, twice that when it has to be turned, and others may wait. */
const PATIENCE_MS = 60_000;

/** ai-service/ of this project. It only answers with the right key and does not keep the file. */
export const aiServiceAt = (url: string, key: string, patience = PATIENCE_MS): AiService => ({
  async suggest(file) {
    let response: Response;
    try {
      response = await fetch(new URL('/suggest', url), {
        method: 'POST',
        headers: { 'X-Service-Key': key, 'Content-Type': 'application/octet-stream' },
        body: new Uint8Array(file),
        redirect: 'error', // the file and the key never go to another address
        signal: AbortSignal.timeout(patience),
      });
    } catch (error) {
      throw new AiProblem((error as Error).name === 'TimeoutError' ? 'TIMEOUT' : 'NOT_REACHED');
    }
    const answer: unknown = await response.json().catch(() => null);
    if (!response.ok) {
      const code = (answer as { error?: { code?: unknown } } | null)?.error?.code;
      throw new AiProblem(typeof code === 'string' ? code : `STATUS_${response.status}`);
    }
    const result = suggestion.safeParse(answer);
    if (!result.success) throw new AiProblem('STRANGE_ANSWER');
    return result.data;
  },
});

/** The AI service of the settings, or null when it is not set up: then patients type everything. */
export const aiServiceFrom = (env: Env): AiService | null =>
  env.AI_SERVICE_URL && env.AI_SERVICE_KEY
    ? aiServiceAt(env.AI_SERVICE_URL, env.AI_SERVICE_KEY)
    : null;
