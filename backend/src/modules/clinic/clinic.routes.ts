import { Router } from 'express';
import type { Context } from '../../lib/context.ts';
import { applicationProblem, currentUser } from '../../middleware/access.ts';
import { clinicFor, settingsOf } from './view.ts';

/** Who is signed in, also for a doctor who still waits for verification. */
export function me(): Router {
  const router = Router();
  router.get('/', (_req, res) => {
    const user = currentUser(res);
    const problem = applicationProblem(user);
    res.json({
      user: {
        id: user.id,
        profileId: user.id,
        role: user.role,
        status: problem ? 'pending' : 'active',
        fullName: user.name,
        email: user.email,
        phone: user.phone,
        createdAt: user.createdAt.toISOString(),
      },
      problem,
    });
  });
  return router;
}

/** Everything the dashboard of the signed-in person shows. */
export function clinic({ database, summaries }: Context): Router {
  const router = Router();
  router.get('/', async (_req, res) => {
    const user = currentUser(res);
    const [data, settings] = await Promise.all([
      clinicFor(database, user),
      settingsOf(database, user.id),
    ]);
    res.json({ clinic: data, ...settings, canSummarize: summaries !== null });
  });
  return router;
}
