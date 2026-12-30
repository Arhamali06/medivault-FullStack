import { Router } from 'express';
import { z } from 'zod';
import type { Prisma } from '../../generated/prisma/client.ts';
import type { Context } from '../../lib/context.ts';
import { missing, refuse } from '../../lib/httpError.ts';
import { CARE_STATE, HISTORY_KIND, valueOf } from '../../lib/labels.ts';
import * as rules from '../../lib/rules.ts';
import { toDay } from '../../lib/time.ts';
import { inTransaction, lockDoctor, lockPatient } from '../../lib/transaction.ts';
import { currentUser } from '../../middleware/access.ts';
import { isAssociated } from '../appointments/schedule.ts';

/** What people change about themselves: profile, settings, notifications, history and notes. */

/* ---- Everybody ---- */

const EMAIL_FIXED = 'You sign in with this email address. Ask the administrator to change it.';

/** Only what is in this list can be changed. Role, verification and suspension are not. */
const userFields = {
  name: rules.fullName.optional(),
  email: rules.email.optional(),
  phone: z.union([rules.phone, z.literal('')]).optional(),
  address: rules.text('Address', 300).optional(),
  photo: rules.photo.optional(),
};
const patientProfile = z.object({
  ...userFields,
  displayName: rules.text('Display name', 100).optional(),
  dateOfBirth: z.union([rules.dateOfBirth, z.literal('')]).optional(),
  gender: z.union([rules.gender, z.literal('')]).optional(),
  bloodGroup: rules.bloodGroup.optional(),
});
const doctorProfile = z.object({
  ...userFields,
  displayName: rules.text('Display name', 100).optional(),
  specialty: rules.requiredText('Specialty', 100).optional(),
  qualifications: rules.requiredText('Qualifications', 300).optional(),
  experience: z.number().int().min(0).max(70).optional(),
  /** In rupees; null = not listed. */
  fee: z.number().int().min(1).max(100_000).nullable().optional(),
  about: rules.text('About', 2000).optional(),
  hospital: rules.text('Hospital', 200).optional(),
});

/** Leaves out what was not sent, so it stays as it is. */
const given = <T extends object>(values: T) =>
  Object.fromEntries(Object.entries(values).filter(([, value]) => value !== undefined)) as {
    [K in keyof T]?: Exclude<T[K], undefined>;
  };

const patientPreferences = z.object({
  appointmentReminders: z.boolean(),
  accessActivity: z.boolean(),
  assistantAccess: z.boolean(),
  emergencyName: rules.text('Name', 100),
  emergencyPhone: rules.text('Phone number', 30),
});
const doctorPreferences = z.object({
  appointmentReminders: z.boolean(),
  recordAlerts: z.boolean(),
  assistantNotifications: z.boolean(),
  assistantUsesRecords: z.boolean(),
});
const adminPreferences = z.object({
  verificationAlerts: z.boolean(),
  userAlerts: z.boolean(),
  securityAlerts: z.boolean(),
  platformUpdates: z.boolean(),
  autoSignOut: z.boolean(),
  compactMenu: z.boolean(),
  rowsPerPage: z.union([z.literal(10), z.literal(20), z.literal(50)]),
});

export function ownProfile({ database }: Context): Router {
  const router = Router();

  router.patch('/profile', async (req, res) => {
    const user = currentUser(res);
    const schema = { patient: patientProfile, doctor: doctorProfile, admin: z.object(userFields) }[
      user.role
    ];
    const { name, email, phone, address, photo, ...own } = rules.parse(schema, req.body);
    if (email && email !== user.email) throw refuse(EMAIL_FIXED, { email: EMAIL_FIXED });
    await inTransaction(database, async (tx) => {
      await tx.user.update({
        where: { id: user.id },
        data: given({
          name,
          phone,
          address,
          image: photo === undefined ? undefined : photo || null,
        }),
      });
      if (user.role === 'patient') {
        const { dateOfBirth, ...rest } = own as Partial<z.infer<typeof patientProfile>>;
        const born =
          dateOfBirth === undefined ? undefined : dateOfBirth ? toDay(dateOfBirth) : null;
        await tx.patient.update({
          where: { id: user.id },
          data: given({ ...rest, dateOfBirth: born }),
        });
      } else if (user.role === 'doctor') {
        const { experience, ...rest } = own as Partial<z.infer<typeof doctorProfile>>;
        await tx.doctor.update({
          where: { id: user.id },
          data: given({ ...rest, experienceYears: experience }),
        });
      }
    });
    res.json({ ok: true });
  });

  router.put('/preferences', async (req, res) => {
    const { id, role } = currentUser(res);
    if (role === 'patient') {
      const input = rules.parse(patientPreferences, req.body);
      const { emergencyName, emergencyPhone: typed, ...switches } = input;
      const saved = await database.patient.findUniqueOrThrow({
        where: { id },
        select: { emergencyPhone: true },
      });
      // The switches send the number along, so an older one may stay until somebody changes it.
      const emergencyPhone =
        typed && typed !== saved.emergencyPhone
          ? rules.parse(z.object({ emergencyPhone: rules.phone }), input).emergencyPhone
          : typed;
      await database.patient.update({
        where: { id },
        data: { emergencyName, emergencyPhone, user: { update: { preferences: switches } } },
      });
    } else {
      const preferences: Prisma.InputJsonObject = rules.parse(
        role === 'doctor' ? doctorPreferences : adminPreferences,
        req.body,
      );
      await database.user.update({ where: { id }, data: { preferences } });
    }
    res.json({ ok: true });
  });

  router.post('/notifications', async (req, res) => {
    const { read, id } = rules.parse(
      z.object({ read: z.boolean(), id: rules.id.optional() }),
      req.body,
    );
    await database.notification.updateMany({
      where: {
        userId: currentUser(res).id,
        ...(id && { id }),
        readAt: read ? null : { not: null },
      },
      data: { readAt: read ? new Date() : null },
    });
    res.json({ ok: true });
  });

  router.post('/notifications/delete', async (req, res) => {
    const { ids } = rules.parse(z.object({ ids: z.array(rules.id).max(500) }), req.body);
    await database.notification.deleteMany({
      where: { userId: currentUser(res).id, id: { in: ids } },
    });
    res.json({ ok: true });
  });

  return router;
}

/* ---- Patients ---- */

const historyBody = z.object({
  kind: z.string().transform((word, context) => {
    const kind = valueOf(HISTORY_KIND, word);
    if (kind) return kind;
    context.addIssue('Choose a type.');
    return z.NEVER;
  }),
  title: z.string().trim().min(1, 'Enter a name.').max(200, 'The name is too long.'),
  detail: rules.text('Detail', 1000),
});

/**
 * Whatever a patient writes is patient-entered: editing an entry a doctor had verified removes that
 * mark, because the doctor did not see the new text.
 */
export function patientHistory({ database }: Context): Router {
  const router = Router();
  const save = (patientId: string, input: z.infer<typeof historyBody>, id?: string) =>
    inTransaction(database, async (tx) => {
      await lockPatient(tx, patientId);
      const twin = await tx.historyEntry.count({
        where: {
          patientId,
          kind: input.kind,
          title: { equals: input.title, mode: 'insensitive' },
          ...(id && { id: { not: id } }),
        },
      });
      if (twin) throw refuse(`"${input.title}" is already in this list.`);
      const data = { ...input, verifiedById: null };
      if (!id) {
        await tx.historyEntry.create({ data: { ...data, patientId } });
        return;
      }
      const { count } = await tx.historyEntry.updateMany({ where: { id, patientId }, data });
      if (!count) throw missing('This entry no longer exists.');
    });
  router.post('/', async (req, res) => {
    await save(currentUser(res).id, rules.parse(historyBody, req.body));
    res.status(201).json({ ok: true });
  });
  router.put('/:id', async (req, res) => {
    await save(currentUser(res).id, rules.parse(historyBody, req.body), req.params.id);
    res.json({ ok: true });
  });
  router.delete('/:id', async (req, res) => {
    await database.historyEntry.deleteMany({
      where: { id: req.params.id, patientId: currentUser(res).id },
    });
    res.json({ ok: true });
  });
  return router;
}

export function savedDoctors({ database }: Context): Router {
  const router = Router();
  router.put('/:id', async (req, res) => {
    const doctorId = req.params.id;
    const known = await database.doctor.count({
      where: { id: doctorId, verification: 'VERIFIED' },
    });
    if (!known) throw missing('This doctor is no longer listed.');
    await database.savedDoctor.createMany({
      data: { patientId: currentUser(res).id, doctorId },
      skipDuplicates: true,
    });
    res.json({ ok: true });
  });
  router.delete('/:id', async (req, res) => {
    await database.savedDoctor.deleteMany({
      where: { patientId: currentUser(res).id, doctorId: req.params.id },
    });
    res.json({ ok: true });
  });
  return router;
}

/* ---- Doctors ---- */

const minute = z.number().int().min(0).max(1440);
const optionalDay = z.union([rules.dateKey('Date'), z.literal('')]);
const scheduleBody = z.object({
  week: z
    .array(
      z.object({
        enabled: z.boolean(),
        slots: z
          .array(z.object({ from: minute, to: minute }))
          .max(12)
          .refine((slots) => {
            const sorted = [...slots].sort((a, b) => a.from - b.from);
            return sorted.every(
              (slot, index) =>
                slot.from < slot.to && (index === 0 || sorted[index - 1]!.to <= slot.from),
            );
          }, 'The hours of a day cannot overlap, and each has to end after it starts.'),
      }),
    )
    .length(7),
  unavailableOn: optionalDay,
  message: rules.text('Message', 500),
  vacation: z
    .object({ enabled: z.boolean(), from: optionalDay, to: optionalDay })
    .refine(
      ({ enabled, from, to }) => !enabled || (from !== '' && from <= to),
      'The vacation has to end after it starts.',
    ),
});

export function doctorSchedule({ database }: Context): Router {
  const router = Router();
  router.put('/', async (req, res) => {
    const { id: doctorId } = currentUser(res);
    const { week, unavailableOn, message, vacation } = rules.parse(scheduleBody, req.body);
    const dayOrNull = (key: string) => (key ? toDay(key) : null);
    await inTransaction(database, async (tx) => {
      await lockDoctor(tx, doctorId);
      await tx.workingHours.deleteMany({ where: { doctorId } });
      await tx.workingHours.createMany({
        data: week.flatMap(({ enabled, slots }, weekday) =>
          slots.map(({ from, to }) => ({
            doctorId,
            weekday,
            fromMinute: from,
            toMinute: to,
            enabled,
          })),
        ),
      });
      await tx.doctor.update({
        where: { id: doctorId },
        data: {
          unavailableOn: dayOrNull(unavailableOn),
          unavailableMessage: message,
          vacationEnabled: vacation.enabled,
          vacationFrom: dayOrNull(vacation.from),
          vacationTo: dayOrNull(vacation.to),
        },
      });
    });
    res.json({ ok: true });
  });
  return router;
}

const noteBody = z.object({
  status: z.enum(['Active', 'Follow-up', 'Inactive']).optional(),
  conditions: z.array(rules.requiredText('Condition', 200)).max(50).optional(),
});

/** A doctor's own notes about one of their patients. */
export function careNotes({ database }: Context): Router {
  const router = Router();
  router.put('/:patientId', async (req, res) => {
    const { id: doctorId } = currentUser(res);
    const { patientId } = req.params;
    const { status, conditions } = rules.parse(noteBody, req.body);
    if (!(await isAssociated(database, doctorId, patientId))) {
      throw refuse('This is not one of your patients.');
    }
    const changes = given({
      status: status && valueOf(CARE_STATE, status)!,
      conditions,
    });
    await database.careNote.upsert({
      where: { doctorId_patientId: { doctorId, patientId } },
      create: { doctorId, patientId, ...changes },
      update: changes,
    });
    res.json({ ok: true });
  });
  return router;
}
