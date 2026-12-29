/** The only place that talks to the MediVault server. An empty VITE_API_URL means "this website". */
const API_URL = import.meta.env.VITE_API_URL ?? 'http://localhost:4000';

export const OFFLINE = 'MediVault cannot be reached. Check your connection and try again.';

export class ApiError extends Error {
  /** 0 = no answer at all. */
  readonly status: number;
  readonly code: string;
  /** Messages for single fields of a form. */
  readonly fields: Record<string, string>;

  constructor(status: number, code: string, message: string, fields: Record<string, string> = {}) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
    this.fields = fields;
  }
}

/** Why the dashboard cannot be used any longer: signed out, suspended or not verified (any more). */
const ENDED = ['ACCOUNT_BLOCKED', 'PENDING', 'REJECTED', 'CHANGES_REQUESTED'];
export const isSessionOver = (error: unknown): error is ApiError =>
  error instanceof ApiError && (error.status === 401 || ENDED.includes(error.code));

let userId = '';
/** The person this page belongs to. The server refuses when another tab signed in as someone else. */
export const setApiUser = (id: string): void => {
  userId = id;
};

export interface RequestOptions {
  method?: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
  /** An object is sent as JSON, a form with its files. */
  body?: object | FormData;
}

async function send(path: string, { method = 'GET', body }: RequestOptions): Promise<Response> {
  const isForm = body instanceof FormData;
  const isJson = !isForm && method !== 'GET' && method !== 'DELETE';
  let response: Response;
  try {
    response = await fetch(`${API_URL}/api${path}`, {
      method,
      credentials: 'include', // the session cookie, which scripts cannot read
      cache: 'no-store',
      headers: {
        ...(isJson && { 'Content-Type': 'application/json' }),
        ...(userId && { 'X-User-Id': userId }),
      },
      body: isForm ? body : isJson ? JSON.stringify(body ?? {}) : undefined,
    });
  } catch {
    throw new ApiError(0, 'OFFLINE', OFFLINE);
  }
  if (response.ok) return response;
  // Our own routes answer with { error: {...} }, the sign-in routes with the error itself.
  interface Answer {
    code?: string;
    message?: string;
    fields?: Record<string, string>;
  }
  const answer = (await response.json().catch(() => null)) as (Answer & { error?: Answer }) | null;
  const { code = 'UNKNOWN', message, fields }: Answer = answer?.error ?? answer ?? {};
  throw new ApiError(
    response.status,
    code,
    message ?? 'Something went wrong. Please try again.',
    fields,
  );
}

export const request = async <T = unknown>(
  path: string,
  options: RequestOptions = {},
): Promise<T> => (await send(path, options)).json() as Promise<T>;

/** Loads a private file. It only lives in the memory of this page. */
export const requestFile = async (path: string): Promise<Blob> => (await send(path, {})).blob();

/** Like requestFile, for previews: null when the file cannot be shown. */
export const previewFile = (path: string): Promise<Blob | null> =>
  requestFile(path).catch(() => null);
