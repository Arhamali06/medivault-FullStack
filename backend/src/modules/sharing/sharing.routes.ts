import { Router } from 'express';
import { z } from 'zod';
import type { RecordCategory } from '../../generated/prisma/enums.ts';
import type { Context } from '../../lib/context.ts';
import { CATEGORY, HISTORY_CATEGORY, PERMISSION, valueOf } from '../../lib/labels.ts';
import * as rules from '../../lib/rules.ts';
import { currentUser } from '../../middleware/access.ts';
import * as service from './sharing.service.ts';

const TOO_LONG = 'Keep each text under 300 characters.';
const shareBody = z.object({
  doctorId: rules.id,
  recordIds: z.array(rules.id).max(1000),
  permission: z.enum(['View Only', 'View and Download']),
  expiresAt: rules.dateKey('Expiry date'),
  requestId: rules.id.optional(),
});
const requestBody = z.object({
  patientId: rules.id,
  categories: z.array(z.string()).min(1, 'Choose at least one type of record.').max(20),
  detail: z.string().trim().max(300, TOO_LONG),
  reason: z
    .string()
    .trim()
    .min(1, 'Enter the reason, so the patient knows why you need the records.')
    .max(300, TOO_LONG),
  appointmentId: z.string().max(100),
});

/** Permissions given by the signed-in patient. */
export function patientShares({ database }: Context): Router {
  const router = Router();
  router.post('/', async (req, res) => {
    const { permission, ...input } = rules.parse(shareBody, req.body);
    const updated = await service.shareRecords(database, currentUser(res), {
      ...input,
      permission: valueOf(PERMISSION, permission)!,
    });
    res.json({ updated });
  });
  router.post('/:id/revoke', async (req, res) => {
    const { recordId } = rules.parse(z.object({ recordId: rules.id.optional() }), req.body);
    await service.revokeShare(database, currentUser(res), req.params.id, recordId);
    res.json({ ok: true });
  });
  return router;
}

export function patientRequests({ database }: Context): Router {
  const router = Router();
  router.post('/:id/decline', async (req, res) => {
    const body = z.object({
      message: z.string().trim().max(300, 'Keep the message under 300 characters.'),
    });
    const { message } = rules.parse(body, req.body);
    await service.declineRequest(database, currentUser(res), req.params.id, message);
    res.json({ ok: true });
  });
  return router;
}

export function doctorRequests({ database }: Context): Router {
  const router = Router();
  router.post('/', async (req, res) => {
    const { categories, ...draft } = rules.parse(requestBody, req.body);
    const known = categories
      .map((word) => valueOf(CATEGORY, word))
      .filter((value): value is RecordCategory => value !== null);
    const includesHistory = categories.includes(HISTORY_CATEGORY);
    rules.parse(
      z.literal(true, 'Choose at least one type of record.'),
      known.length > 0 || includesHistory,
    );
    await service.askForRecords(database, currentUser(res), {
      ...draft,
      categories: [...new Set(known)],
      includesHistory,
    });
    res.status(201).json({ ok: true });
  });
  router.post('/:id/cancel', async (req, res) => {
    await service.cancelRequest(database, currentUser(res), req.params.id);
    res.json({ ok: true });
  });
  return router;
}
