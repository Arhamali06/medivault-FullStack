import type { ErrorRequestHandler, RequestHandler } from 'express';
import { MulterError } from 'multer';
import { HttpError, invalid } from '../lib/httpError.ts';

export const notFound: RequestHandler = (_req, _res, next) => {
  next(new HttpError(404, 'NOT_FOUND', 'This address does not exist.'));
};

/** Turns the errors of the upload and of Express for a bad request into one we can show. */
function readable(error: unknown): HttpError | null {
  if (error instanceof HttpError) return error;
  if (error instanceof MulterError) {
    return error.code === 'LIMIT_FILE_SIZE'
      ? invalid(
          'The file is too large.',
          error.field ? { [error.field]: 'The file is too large' } : undefined,
        )
      : invalid('The files could not be read.');
  }
  const status = (error as { status?: unknown } | null)?.status;
  return typeof status === 'number' && status >= 400 && status < 500
    ? new HttpError(status, 'BAD_REQUEST', 'The request could not be read.')
    : null;
}

/** The one place that answers with an error. Details of unexpected errors only go to the log. */
export const errorHandler: ErrorRequestHandler = (error, req, res, next) => {
  if (res.headersSent) {
    next(error);
    return;
  }
  const known = readable(error);
  if (known) {
    const { status, code, message, fields } = known;
    res.status(status).json({ error: { code, message, ...(fields && { fields }) } });
    return;
  }
  req.log.error({ err: error }, 'Unexpected error');
  res.status(500).json({
    error: { code: 'INTERNAL', message: 'Something went wrong. Please try again.' },
  });
};
