import type {
  ActivityKind,
  AuditKind,
  NotificationTopic,
  Prisma,
} from '../generated/prisma/client.ts';
import type { Transaction } from './transaction.ts';

/**
 * Collects the messages and log lines of one action and saves them together with it. Write who did
 * what to whom, never the title or content of a medical record or the reason of an appointment.
 */
export class Events {
  readonly #notices: Prisma.NotificationCreateManyInput[] = [];
  readonly #adminNotices: Omit<Prisma.NotificationCreateManyInput, 'userId'>[] = [];
  readonly #activity: Prisma.DoctorActivityCreateManyInput[] = [];
  readonly #audit: Prisma.AuditLogCreateManyInput[] = [];

  notice(userId: string, topic: NotificationTopic, text: string, requestId?: string): this {
    this.#notices.push({ userId, topic, text, requestId: requestId ?? null });
    return this;
  }

  /** For every administrator. */
  adminNotice(topic: NotificationTopic, title: string, text: string, aboutUserId?: string): this {
    this.#adminNotices.push({ topic, title, text, aboutUserId: aboutUserId ?? null });
    return this;
  }

  /** A line in "Recent Activity" of a doctor. */
  activity(doctorId: string, kind: ActivityKind, title: string, detail: string): this {
    this.#activity.push({ doctorId, kind, title, detail });
    return this;
  }

  audit(kind: AuditKind, detail: string, actorId: string, subjectId?: string): this {
    this.#audit.push({ kind, detail, actorId, subjectId: subjectId ?? null });
    return this;
  }

  async save(tx: Transaction): Promise<void> {
    const notices = [...this.#notices];
    if (this.#adminNotices.length) {
      const admins = await tx.user.findMany({ where: { role: 'admin' }, select: { id: true } });
      for (const { id } of admins) {
        notices.push(...this.#adminNotices.map((item) => ({ ...item, userId: id })));
      }
    }
    if (notices.length) await tx.notification.createMany({ data: notices });
    if (this.#activity.length) await tx.doctorActivity.createMany({ data: this.#activity });
    if (this.#audit.length) await tx.auditLog.createMany({ data: this.#audit });
  }
}
