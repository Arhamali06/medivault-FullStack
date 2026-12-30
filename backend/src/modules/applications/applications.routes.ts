import { Router } from 'express';
import type { Context } from '../../lib/context.ts';
import { documentUpload } from '../../lib/files.ts';
import { HttpError } from '../../lib/httpError.ts';
import { DOCUMENT_KIND } from '../../lib/labels.ts';
import * as rules from '../../lib/rules.ts';
import { dayKey } from '../../lib/time.ts';
import { currentUser } from '../../middleware/access.ts';
import * as service from './applications.service.ts';
import { resendCode } from './signup.service.ts';

type Uploads = Record<string, Express.Multer.File[]>;

/** Open to everybody. Nobody can choose to be an administrator here. */
export function registration(context: Context): Router {
  const router = Router();
  router.post('/patient', async (req, res) => {
    const input = rules.parse(service.patientBody, req.body);
    res.status(202).json(await service.registerPatient(context, input));
  });
  router.post('/doctor', documentUpload.fields(service.UPLOAD_FIELDS), async (req, res) => {
    const input = rules.parse(service.doctorBody, req.body);
    const uploads = (req.files ?? {}) as Uploads;
    res.status(202).json(await service.registerDoctor(context, input, uploads));
  });
  return router;
}

/** The code that was emailed after signing up. There is no account before it is right. */
export function signupCode(context: Context): Router {
  const router = Router();
  router.post('/', async (req, res) => {
    await service.finishSignup(context, rules.parse(service.codeBody, req.body));
    res.status(201).json({ ok: true });
  });
  router.post('/resend', async (req, res) => {
    await resendCode(context, rules.parse(service.codeBody.pick({ id: true }), req.body).id);
    res.json({ ok: true });
  });
  return router;
}

/** For a doctor who is signed in but not verified yet. This is all they can reach. */
export function ownApplication(context: Context): Router {
  const router = Router();
  router.use((_req, res, next) => {
    if (currentUser(res).role !== 'doctor') {
      throw new HttpError(403, 'FORBIDDEN', 'You do not have access to this.');
    }
    next();
  });
  router.get('/', async (_req, res) => {
    const open = await service.correctionOf(context, currentUser(res).id);
    res.json({
      correction: open && {
        message: open.reason,
        documents: open.requested.map((kind) => DOCUMENT_KIND[kind]),
        cnic: open.cnic,
        licenseNumber: open.licenseNumber,
        licenseExpiry: dayKey(open.licenseExpiry),
      },
    });
  });
  router.post('/documents', documentUpload.fields(service.UPLOAD_FIELDS), async (req, res) => {
    const uploads = (req.files ?? {}) as Uploads;
    await service.correctApplication(context, currentUser(res), req.body, uploads);
    res.json({ ok: true });
  });
  return router;
}
