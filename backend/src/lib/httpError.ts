/** An error whose message may be shown to the person using the app. */
export class HttpError extends Error {
  readonly status: number;
  readonly code: string;
  /** Messages for single fields of a form. */
  readonly fields: Record<string, string> | undefined;

  constructor(status: number, code: string, message: string, fields?: Record<string, string>) {
    super(message);
    this.name = 'HttpError';
    this.status = status;
    this.code = code;
    this.fields = fields;
  }
}

/** The request was understood, but a rule of MediVault does not allow it. */
export const refuse = (message: string, fields?: Record<string, string>): HttpError =>
  new HttpError(409, 'REFUSED', message, fields);
export const invalid = (message: string, fields?: Record<string, string>): HttpError =>
  new HttpError(400, 'INVALID', message, fields);
/** Also used for things that exist but belong to somebody else, so nobody can find out that they do. */
export const missing = (message: string): HttpError => new HttpError(404, 'NOT_FOUND', message);
