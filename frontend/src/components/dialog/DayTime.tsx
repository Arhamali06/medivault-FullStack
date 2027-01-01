import { useState } from 'react';
import type { OpenSlot } from '../../utils/schedule';
import { dateKeyFromToday, fromDateKey, todayKey } from '../../utils/dates';
import { Icon } from '../patient/icons/Icon';
import './daytime.css';

const MAX_DAYS = 365;
const WEEK = 7;
const PARTS = [
  { name: 'Morning', has: (time: string) => /AM$/i.test(time) },
  { name: 'Afternoon', has: (time: string) => /^(12|0?[1-4]):.*PM$/i.test(time) },
  { name: 'Evening', has: (time: string) => /^(0?[5-9]|10|11):.*PM$/i.test(time) },
];

const offsetOf = (key: string): number =>
  Math.round((fromDateKey(key).getTime() - fromDateKey(todayKey()).getTime()) / 864e5);
const weekOf = (key: string): number => (key ? Math.max(0, Math.floor(offsetOf(key) / WEEK)) : 0);

export const longDay = (key: string): string =>
  fromDateKey(key).toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' });

interface DayTimeProps {
  date: string;
  time: string;
  /** The times of a day, and why there are none when the doctor does not work. */
  planOf: (date: string) => { slots: OpenSlot[]; closed: string };
  onChange: (date: string, time: string) => void;
}

/** Seven days at a time and the free times of the chosen one. */
export function DayTime({ date, time, planOf, onChange }: DayTimeProps) {
  const [week, setWeek] = useState(() => weekOf(date));
  const plan = planOf(date);
  const hasFree = plan.slots.some((slot) => slot.free);
  const days = Array.from({ length: WEEK }, (_, index) => week * WEEK + index).filter(
    (offset) => offset <= MAX_DAYS,
  );
  const changeDate = (key: string) => {
    setWeek(weekOf(key));
    onChange(key, '');
  };

  return (
    <>
      <div className="booking-head">
        <h3>Day</h3>
        <label className="booking-date">
          <input
            type="date"
            aria-label="Choose another date"
            min={todayKey()}
            max={dateKeyFromToday(MAX_DAYS)}
            value={date}
            onChange={(event) => changeDate(event.target.value)}
          />
        </label>
        <button
          type="button"
          className="booking-week"
          aria-label="Week before"
          disabled={!week}
          onClick={() => setWeek(week - 1)}
        >
          <Icon name="arr" />
        </button>
        <button
          type="button"
          className="booking-week"
          aria-label="Next week"
          disabled={(week + 1) * WEEK > MAX_DAYS}
          onClick={() => setWeek(week + 1)}
        >
          <Icon name="arr" />
        </button>
      </div>
      <div className="booking-days" role="group" aria-label="Day of the visit" key={week}>
        {days.map((offset) => {
          const key = dateKeyFromToday(offset);
          const day = fromDateKey(key);
          const free = planOf(key).slots.some((slot) => slot.free);
          return (
            <button
              key={key}
              type="button"
              aria-pressed={key === date}
              aria-label={`${longDay(key)}${free ? '' : ', no free times'}`}
              disabled={!free}
              onClick={() => changeDate(key)}
            >
              <small>
                {offset ? day.toLocaleDateString('en-US', { weekday: 'short' }) : 'Today'}
              </small>
              <b>{day.getDate()}</b>
              <small>{day.toLocaleDateString('en-US', { month: 'short' })}</small>
            </button>
          );
        })}
      </div>

      <h3 className="booking-label">Time</h3>
      <div key={date} className="booking-times">
        {PARTS.map(({ name, has }) => {
          const slots = plan.slots.filter((slot) => has(slot.time));
          if (!slots.length || !hasFree) return null;
          return (
            <div key={name} role="group" aria-label={name}>
              <small>{name}</small>
              <div>
                {slots.map((slot) => (
                  <button
                    type="button"
                    key={slot.time}
                    aria-pressed={time === slot.time}
                    disabled={!slot.free}
                    title={slot.free ? undefined : 'This time is not available'}
                    onClick={() => onChange(date, slot.time)}
                  >
                    {slot.time}
                  </button>
                ))}
              </div>
            </div>
          );
        })}
        {!hasFree && (
          <p className="booking-hint">
            {!date
              ? 'Choose a day to see the available times.'
              : plan.closed || 'No times are left on this day. Choose another one.'}
          </p>
        )}
      </div>
    </>
  );
}
