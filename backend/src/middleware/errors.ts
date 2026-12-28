import type { ErrorRequestHandler, RequestHandler } from 'express';
import { HttpError } from '../lib/httpError.ts';

export const notFound: RequestHandler = (_req, _res, next) => {
  next(new HttpError(404, 'NOT_FOUND', 'This address does not exist.'));
};

/** Express marks its own errors for a bad request (such as broken JSON) with a 4xx status. */
const clientStatus = (error: unknown): number | null => {
  const status = (error as { status?: unknown } | null)?.status;
  return typeof status === 'number' && status >= 400 && status < 500 ? status : null;
};

/** The one place that answers with an error. Details of unexpected errors only go to the log. */
export const errorHandler: ErrorRequestHandler = (error, req, res, next) => {
  if (res.headersSent) {
    next(error);
    return;
  }
  if (error instanceof HttpError) {
    res.status(error.status).json({ error: { code: error.code, message: error.message } });
    return;
  }
  const status = clientStatus(error);
  if (status) {
    res.status(status).json({
      error: { code: 'BAD_REQUEST', message: 'The request could not be read.' },
    });
    return;
  }
  req.log.error({ err: error }, 'Unexpected error');
  res.status(500).json({
    error: { code: 'INTERNAL', message: 'Something went wrong. Please try again.' },
  });
};
