import { Router } from 'express';
import { z } from 'zod';
import type { AuditKind, DocumentKind, DoctorVerification } from '../../generated/prisma/enums.ts';
import type { Prisma } from '../../generated/prisma/client.ts';
import type { Context } from '../../lib/context.ts';
import { Events } from '../../lib/events.ts';
import { sendFile } from '../../lib/files.ts';
import { missing, refuse } from '../../lib/httpError.ts';
import { DOCUMENT_KIND, REVIEW_CHECK, VERIFICATION, valueOf } from '../../lib/labels.ts';
import * as rules from '../../lib/rules.ts';
import { BUCKETS } from '../../lib/storage.ts';
import { dayKey, todayKey } from '../../lib/time.ts';
import { inTransaction, lockDoctor, violates, type Transaction } from '../../lib/transaction.ts';
import { currentUser, type CurrentUser } from '../../middleware/access.ts';
import { requiredDocuments } from '../applications/applications.service.ts';

/**
 * Everything the administrator can change: accounts, contact details and the verification of doctors.
 * There is no route for medical records, history or notes, because an administrator has no access to
 * them.
 */

/* ---- Accounts ---- */

const statusBody = z.object({
  ids: z.array(rules.id).min(1).max(1000),
  status: z.enum(['Active', 'Suspended']),
});
const contactBody = z.object({
  name: rules.fullName,
  email: rules.email,
  phone: rules.phone,
  address: rules.text('Address', 300),
});

export function accountRoutes({ database }: Context): Router {
  const router = Router();

  /** Suspending ends every session of these people in the same change. Nothing is deleted. */
  router.post('/status', async (req, res) => {
    const { ids, status } = rules.parse(statusBody, req.body);
    const admin = currentUser(res);
    const banned = status === 'Suspended';
    const verb = banned ? 'suspended' : 'reactivated';
    const count = await inTransaction(database, async (tx) => {
      const targets = await tx.user.findMany({
        where: { id: { in: ids }, role: { not: 'admin' }, banned: !banned },
        select: { id: true, name: true },
      });
      if (!targets.length) return 0;
      const found = { in: targets.map(({ id }) => id) };
      await tx.user.updateMany({
        where: { id: found },
        data: { banned, banReason: banned ? 'Suspended by an administrator' : null },
      });
      if (banned) await tx.session.deleteMany({ where: { userId: found } });
      const events = new Events();
      for (const { id, name } of targets) {
        events.audit(
          banned ? 'ACCOUNT_SUSPENDED' : 'ACCOUNT_REACTIVATED',
          `${name}'s account was ${verb}.`,
          admin.id,
          id,
        );
      }
      const [first] = targets;
      if (targets.length === 1 && first) {
        const text = `${first.name}'s account was ${verb}.`;
        events.adminNotice('SECURITY', `Account ${verb}`, text, first.id);
      } else {
        const text = `${targets.length} accounts were ${verb}.`;
        events.adminNotice('SECURITY', `Accounts ${verb}`, text);
      }
      await events.save(tx);
      return targets.length;
    });
    res.json({ count });
  });

  /** Contact details only. What a doctor practises is part of the verification, not of this form. */
  router.patch('/:id', async (req, res) => {
    const contact = rules.parse(contactBody, req.body);
    const { id } = req.params;
    await inTransaction(database, async (tx) => {
      const user = await tx.user.findFirst({
        where: { id, role: { not: 'admin' } },
        include: { doctor: { select: { displayName: true } } },
      });
      if (!user) throw missing('This user no longer exists.');
      const emailChanged = user.email !== contact.email;
      await tx.user.update({
        where: { id },
        data: { ...contact, ...(emailChanged && { emailVerified: false }) },
      });
      // The display name follows the full name until the doctor chooses a different one.
      if (user.doctor?.displayName === user.name) {
        await tx.doctor.update({ where: { id }, data: { displayName: contact.name } });
      }
      await new Events()
        .audit(
          'ACCOUNT_EDITED',
          `The contact details of ${contact.name} were changed.`,
          currentUser(res).id,
          id,
        )
        .save(tx);
    }).catch((error: unknown) => {
      if (violates(error, 'email')) {
        throw refuse('Another account already uses this email address.');
      }
      throw error;
    });
    res.json({ ok: true });
  });

  return router;
}

/* ---- Verification of doctors ---- */

const GONE = 'This application no longer exists.';

/** Loads an application; other decisions about the same doctor wait until this one is saved. */
async function loadApplication(tx: Transaction, doctorId: string) {
  await lockDoctor(tx, doctorId);
  const application = await tx.doctorApplication.findUnique({
    where: { doctorId },
    include: {
      documents: { select: { kind: true } },
      doctor: { include: { user: { select: { name: true } } } },
    },
  });
  if (!application) throw missing(GONE);
  return application;
}
type Application = Awaited<ReturnType<typeof loadApplication>>;

/** Which decision may follow which. A verified doctor is not rejected later but suspended. */
const ALLOWED_FROM: Record<DoctorVerification, DoctorVerification> = {
  VERIFIED: 'PENDING',
  REJECTED: 'PENDING',
  PENDING: 'REJECTED',
};

function assertStatus({ doctor }: Application, expected: DoctorVerification): void {
  if (doctor.verification === expected) return;
  const word = VERIFICATION[doctor.verification].toLowerCase();
  throw refuse(`This application is ${word} and cannot be changed this way.`);
}

/** Why this doctor cannot be approved yet, or null. */
function approvalProblem({ doctor, documents, licenseExpiry, checks }: Application): string | null {
  const absent = requiredDocuments(doctor.specialty).filter(
    (kind) => !documents.some((item) => item.kind === kind),
  );
  if (absent.length) {
    return `Still missing: ${absent.map((kind) => DOCUMENT_KIND[kind]).join(', ')}.`;
  }
  if (dayKey(licenseExpiry) < todayKey()) {
    return 'The license has expired. Ask for a renewed one.';
  }
  return Object.keys(REVIEW_CHECK).every((check) => checks.some((item) => item === check))
    ? null
    : 'Confirm every point of the checklist first.';
}

async function decide(
  tx: Transaction,
  admin: CurrentUser,
  application: Application,
  verification: DoctorVerification,
  changes: Prisma.DoctorApplicationUpdateInput,
  kind: AuditKind,
  outcome: string,
  title?: string,
): Promise<void> {
  assertStatus(application, ALLOWED_FROM[verification]);
  const { doctorId, doctor } = application;
  await tx.doctor.update({ where: { id: doctorId }, data: { verification } });
  await tx.doctorApplication.update({
    where: { doctorId },
    data: { stage: 'UNDER_REVIEW', ...changes },
  });
  const text = `The verification of ${doctor.user.name} was ${outcome}.`;
  const events = new Events().audit(kind, text, admin.id, doctorId);
  if (title) events.adminNotice('VERIFICATION', title, text, doctorId);
  await events.save(tx);
}

const longText = (empty: string) =>
  z.string().trim().min(1, empty).max(300, 'Keep the text under 300 characters.');
const rejectBody = z.object({ reason: longText('Enter the reason for the rejection.') });
const changesBody = z.object({
  documents: z.array(z.string()).min(1, 'Choose at least one document.').max(6),
  reason: longText('Tell the doctor what has to change.'),
});
const checkBody = z.object({
  check: z.enum(['identity', 'license', 'degree', 'register']),
  on: z.boolean(),
});

export function applicationRoutes({ database, storage }: Context): Router {
  const router = Router();

  /** Opening a new application moves it to "Under Review". */
  router.post('/:id/start', async (req, res) => {
    await inTransaction(database, async (tx) => {
      const application = await loadApplication(tx, req.params.id);
      const { doctorId, doctor, stage } = application;
      if (stage !== 'NEW' || doctor.verification !== 'PENDING') return;
      await tx.doctorApplication.update({ where: { doctorId }, data: { stage: 'UNDER_REVIEW' } });
      const text = `The application of ${doctor.user.name} is under review.`;
      await new Events().audit('REVIEW_STARTED', text, currentUser(res).id, doctorId).save(tx);
    });
    res.json({ ok: true });
  });

  router.post('/:id/check', async (req, res) => {
    const { check, on } = rules.parse(checkBody, req.body);
    const value = valueOf(REVIEW_CHECK, check)!;
    await inTransaction(database, async (tx) => {
      const application = await loadApplication(tx, req.params.id);
      assertStatus(application, 'PENDING');
      const others = application.checks.filter((item) => item !== value);
      await tx.doctorApplication.update({
        where: { doctorId: application.doctorId },
        data: { checks: on ? [...others, value] : others },
      });
    });
    res.json({ ok: true });
  });

  router.post('/:id/approve', async (req, res) => {
    await inTransaction(database, async (tx) => {
      const application = await loadApplication(tx, req.params.id);
      assertStatus(application, 'PENDING');
      const problem = approvalProblem(application);
      if (problem) throw refuse(problem);
      await decide(
        tx,
        currentUser(res),
        application,
        'VERIFIED',
        { reviewedAt: new Date(), reason: '', requestedDocuments: [] },
        'DOCTOR_APPROVED',
        'approved',
        'Doctor application approved',
      );
    });
    res.json({ ok: true });
  });

  router.post('/:id/reject', async (req, res) => {
    const { reason } = rules.parse(rejectBody, req.body);
    await inTransaction(database, async (tx) => {
      const application = await loadApplication(tx, req.params.id);
      await decide(
        tx,
        currentUser(res),
        application,
        'REJECTED',
        { reviewedAt: new Date(), reason, requestedDocuments: [] },
        'DOCTOR_REJECTED',
        'rejected',
        'Doctor application rejected',
      );
    });
    res.json({ ok: true });
  });

  /** Puts a rejected application back in the list of pending ones. */
  router.post('/:id/reopen', async (req, res) => {
    await inTransaction(database, async (tx) => {
      const application = await loadApplication(tx, req.params.id);
      await decide(
        tx,
        currentUser(res),
        application,
        'PENDING',
        { reviewedAt: null, reason: '' },
        'REVIEW_REOPENED',
        'reopened',
      );
    });
    res.json({ ok: true });
  });

  /** Sends the application back to the doctor, who then hands in these documents again. */
  router.post('/:id/request-changes', async (req, res) => {
    const { documents, reason } = rules.parse(changesBody, req.body);
    const kinds = documents
      .map((word) => valueOf(DOCUMENT_KIND, word))
      .filter((kind): kind is DocumentKind => kind !== null);
    if (!kinds.length) throw refuse('Choose at least one document.');
    await inTransaction(database, async (tx) => {
      const application = await loadApplication(tx, req.params.id);
      assertStatus(application, 'PENDING');
      const { doctorId, doctor } = application;
      await tx.doctorApplication.update({
        where: { doctorId },
        data: { stage: 'CHANGES_REQUESTED', requestedDocuments: [...new Set(kinds)], reason },
      });
      const text = `${doctor.user.name} was asked to send documents again.`;
      await new Events().audit('CHANGES_REQUESTED', text, currentUser(res).id, doctorId).save(tx);
    });
    res.json({ ok: true });
  });

  /** A document of an application. Medical records are in another bucket this route cannot read. */
  router.get('/documents/:id/file', async (req, res) => {
    const document = await database.doctorDocument.findUnique({ where: { id: req.params.id } });
    const key = document?.storageKey;
    const content = key && (await storage.read(BUCKETS.documents, key));
    if (!document || !content) throw missing('This file is not available.');
    sendFile(res, {
      content,
      key,
      name: document.fileName,
      download: req.query.download === '1',
    });
  });

  return router;
}
