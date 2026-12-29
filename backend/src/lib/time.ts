/**
 * Days and times as people in Pakistan see them, wherever the server runs. A "date key" is a day such
 * as "2026-12-29". Pakistan is five hours ahead of UTC all year.
 */

const OFFSET = 5 * 3_600_000;
const DAY = 86_400_000;
export const VISIT_MINUTES = 30;
export const DATE_KEY = /^\d{4}-\d{2}-\d{2}$/;
export const TIME = /^(0[1-9]|1[0-2]):[0-5]\d (AM|PM)$/;

export const dateKeyOf = (moment: Date): string =>
  new Date(moment.getTime() + OFFSET).toISOString().slice(0, 10);
export const todayKey = (): string => dateKeyOf(new Date());
export const dateKeyFromToday = (days: number): string =>
  dateKeyOf(new Date(Date.now() + days * DAY));

/** For columns of the type "date", which have no time zone. */
export const toDay = (key: string): Date => new Date(`${key}T00:00:00Z`);
export const dayKey = (day: Date | null): string => day?.toISOString().slice(0, 10) ?? '';

export const isDateKey = (key: string): boolean =>
  DATE_KEY.test(key) && !Number.isNaN(toDay(key).getTime()) && dayKey(toDay(key)) === key;

/** 0 = Monday, 6 = Sunday. */
export const weekdayOf = (key: string): number => (toDay(key).getUTCDay() + 6) % 7;

/** "09:30 AM" -> minutes after midnight. */
export function parseTime(time: string): number {
  const hours = Number(time.slice(0, 2)) % 12;
  return hours * 60 + Number(time.slice(3, 5)) + (time.endsWith('PM') ? 720 : 0);
}

export function formatTime(minutes: number): string {
  const hours = Math.floor(minutes / 60);
  const pad = (value: number) => String(value).padStart(2, '0');
  return `${pad(hours % 12 || 12)}:${pad(minutes % 60)} ${hours < 12 ? 'AM' : 'PM'}`;
}

export const timeOf = (moment: Date): string => {
  const local = new Date(moment.getTime() + OFFSET);
  return formatTime(local.getUTCHours() * 60 + local.getUTCMinutes());
};

export function visitTimes(date: string, time: string): { startsAt: Date; endsAt: Date } {
  const startsAt = new Date(toDay(date).getTime() - OFFSET + parseTime(time) * 60_000);
  return { startsAt, endsAt: new Date(startsAt.getTime() + VISIT_MINUTES * 60_000) };
}

/** "Dec 29, 2026" */
export const formatDay = (key: string): string =>
  toDay(key).toLocaleDateString('en-US', {
    month: 'short',
    day: '2-digit',
    year: 'numeric',
    timeZone: 'UTC',
  });

/** "Dec 29, 2026 at 09:30 AM" */
export const formatMoment = (moment: Date): string =>
  `${formatDay(dateKeyOf(moment))} at ${timeOf(moment)}`;
