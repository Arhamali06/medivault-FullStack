import { Router } from 'express';
import type { Database } from '../../lib/database.ts';

/** Tells the hosting service, and us, whether the API and the database are working. */
export function healthRoutes(database: Database): Router {
  const router = Router();
  router.get('/', async (req, res) => {
    try {
      await database.$queryRaw`SELECT 1`;
      res.json({ status: 'ok', database: 'up' });
    } catch (error) {
      req.log.error({ err: error }, 'The database cannot be reached');
      res.status(503).json({ status: 'error', database: 'down' });
    }
  });
  return router;
}
