import { Router } from 'express';
import { z } from 'zod';
import type { Context } from '../../lib/context.ts';
import { VISIT_STATUS, VISIT_TYPE, valueOf } from '../../lib/labels.ts';
import * as rules from '../../lib/rules.ts';
import { TIME } from '../../lib/time.ts';
import { currentUser } from '../../middleware/access.ts';
import * as service from './appointments.service.ts';

const slot = {
  date: rules.dateKey('Date'),
  time: z.string().regex(TIME, 'Choose a date and an available time.'),
};
const reason = z
  .string()
  .trim()
  .min(1, 'Enter the reason for the appointment.')
  .max(300, 'Keep the reason under 300 characters.');
const requestBody = z.object({ doctorId: rules.id, ...slot, reason });
const bookBody = z.object({
  patientId: rules.id,
  ...slot,
  reason,
  type: z.string().transform((word, context) => {
    const type = valueOf(VISIT_TYPE, word);
    if (type) return type;
    context.addIssue('Choose the type of the appointment.');
    return z.NEVER;
  }),
});
const statusBody = z.object({
  status: z.enum(['Rejected', 'Cancelled', 'Completed', 'No-show']),
});

export function patientAppointments({ database }: Context): Router {
  const router = Router();
  router.post('/', async (req, res) => {
    await service.requestAppointment(
      database,
      currentUser(res),
      rules.parse(requestBody, req.body),
    );
    res.status(201).json({ ok: true });
  });
  router.post('/:id/cancel', async (req, res) => {
    await service.cancelByPatient(database, currentUser(res), req.params.id);
    res.json({ ok: true });
  });
  return router;
}

export function doctorAppointments({ database }: Context): Router {
  const router = Router();
  router.post('/', async (req, res) => {
    await service.bookForPatient(database, currentUser(res), rules.parse(bookBody, req.body));
    res.status(201).json({ ok: true });
  });
  router.post('/:id/accept', async (req, res) => {
    await service.acceptAppointment(database, currentUser(res), req.params.id);
    res.json({ ok: true });
  });
  router.post('/:id/status', async (req, res) => {
    const { status } = rules.parse(statusBody, req.body);
    const value = valueOf(VISIT_STATUS, status) as service.DoctorChange;
    await service.setStatus(database, currentUser(res), req.params.id, value);
    res.json({ ok: true });
  });
  router.post('/:id/reschedule', async (req, res) => {
    const time = rules.parse(z.object(slot), req.body);
    await service.reschedule(database, currentUser(res), req.params.id, time);
    res.json({ ok: true });
  });
  return router;
}
