import { pino, type Logger } from 'pino';

/** Session cookies and tokens never reach the log. */
export const createLogger = (level = 'info'): Logger =>
  pino({
    level,
    redact: ['req.headers.cookie', 'req.headers.authorization', 'res.headers["set-cookie"]'],
  });
