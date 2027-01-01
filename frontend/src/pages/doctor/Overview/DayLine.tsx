import { useEffect, useRef, type CSSProperties } from 'react';
import { PatientAvatar } from '../../../components/doctor/ui/Avatars';
import { useDoctor } from '../../../context/DoctorStore';
import type { Visit } from '../../../types/doctor';
import { fromDateKey, todayKey } from '../../../utils/dates';
import { VISIT_MINUTES, parseTime, statusOf } from '../../../utils/schedule';

const WIDTH = 1000;
const BASE = 56;
/** Half the width of one heartbeat. */
const BEAT = 18;

const hourLabel = (hour: number) => `${hour % 12 || 12} ${hour % 24 < 12 ? 'AM' : 'PM'}`;

interface DayLineProps {
  /** Date key of the day. */
  day: string;
  /** Booked visits of that day, earliest first. */
  visits: Visit[];
}

/** The working day as a heartbeat: it beats at every visit, and a mark moves along with the clock. */
export function DayLine({ day, visits }: DayLineProps) {
  const { availability, patientById, openModal } = useDoctor();
  const scroller = useRef<HTMLDivElement>(null);

  const open = availability.week[(fromDateKey(day).getDay() + 6) % 7];
  const starts = visits.map((visit) => parseTime(visit.time));
  const edges = [
    ...starts.flatMap((at) => [at, at + VISIT_MINUTES]),
    ...(open.enabled ? open.slots.flatMap((slot) => [slot.from, slot.to]) : []),
  ];
  const first = Math.floor((edges.length ? Math.min(...edges) : 540) / 60);
  const last = Math.ceil((edges.length ? Math.max(...edges) : 1020) / 60);
  const hours = Array.from({ length: last - first + 1 }, (_, index) => first + index);
  const part = (minutes: number) => (minutes - first * 60) / ((last - first) * 60);

  let drawn = 0;
  const path = starts.reduce((line, at) => {
    const x = part(at + VISIT_MINUTES / 2) * WIDTH;
    if (x - BEAT < drawn) return line;
    drawn = x + BEAT;
    return `${line}H${x - BEAT}l5 -5 5 5h3l6 -34 7 46 6 -17 4 5`;
  }, `M0 ${BASE}`);
  const line = `${path}H${WIDTH}`;

  const clock = new Date();
  const now = part(clock.getHours() * 60 + clock.getMinutes());
  const showNow = day === todayKey() && now >= 0 && now <= 1;
  useEffect(() => {
    // On a phone the line is wider than the screen: start where the day is now.
    const box = scroller.current;
    if (box) box.scrollLeft = showNow ? now * box.scrollWidth - box.clientWidth / 2 : 0;
    // Only when another day is shown, not every minute.
  }, [day]);

  return (
    <div className="day-line" ref={scroller} role="group" aria-label="Visits by the hour">
      <div className="day-track" key={day}>
        <svg viewBox={`0 0 ${WIDTH} 80`} preserveAspectRatio="none" aria-hidden="true">
          <path className="day-base" d={line} />
          <path className="day-draw" d={line} pathLength="1" />
        </svg>
        {showNow && (
          <span className="day-now" style={{ left: `${now * 100}%` }} aria-hidden="true">
            <small>Now</small>
          </span>
        )}
        {visits.map((visit, index) => {
          const patient = patientById(visit.patientId);
          const at = part(starts[index] + VISIT_MINUTES / 2);
          return (
            patient && (
              <button
                key={visit.id}
                type="button"
                className={`day-pin${statusOf(visit) === 'Confirmed' ? '' : ' is-over'}${at > 0.85 ? ' at-end' : at < 0.15 ? ' at-start' : ''}`}
                style={{ left: `${at * 100}%`, '--n': index } as CSSProperties}
                aria-label={`${visit.time}, ${patient.name}, ${visit.type}`}
                onClick={() => openModal({ kind: 'visit', id: visit.id })}
              >
                <PatientAvatar patient={patient} size={42} />
                <span className="day-tip" aria-hidden="true">
                  <b>{patient.name}</b>
                  {visit.time}, {visit.type}
                </span>
              </button>
            )
          );
        })}
        <ol aria-hidden="true">
          {hours.map((hour) => (
            <li key={hour} style={{ left: `${part(hour * 60) * 100}%` }}>
              {hourLabel(hour)}
            </li>
          ))}
        </ol>
      </div>
    </div>
  );
}
