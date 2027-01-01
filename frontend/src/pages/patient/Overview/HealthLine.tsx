import { useEffect, useRef, type CSSProperties } from 'react';
import { Link } from 'react-router-dom';
import { Icon } from '../../../components/patient/icons/Icon';
import type { IconName } from '../../../components/patient/icons/iconNames';
import { PATIENT_ROUTES } from '../../../routes/paths';
import { showDay, todayKey } from '../../../utils/dates';

export interface LineEvent {
  id: string;
  /** Date key. */
  date: string;
  title: string;
  icon: IconName;
  /** Category of a record, or "Visit". */
  kind: string;
  open: () => void;
}

const MONTHS_BACK = 11;
const MONTHS = MONTHS_BACK + 2;
const PINS = 3;
const STEP = 100;
const BASE = 56;

/** How high the line beats in a month with this many events. */
const peak = (count: number): number => (count ? Math.min(20 + count * 10, 48) : 0);

function months() {
  const now = new Date();
  return Array.from({ length: MONTHS }, (_, index) => {
    const date = new Date(now.getFullYear(), now.getMonth() - MONTHS_BACK + index, 1);
    const month = date.getMonth();
    return {
      key: `${date.getFullYear()}-${String(month + 1).padStart(2, '0')}`,
      label: date.toLocaleDateString('en-US', { month: 'short' }),
      year: index === 0 || month === 0 ? date.getFullYear() : undefined,
    };
  });
}

/** One heartbeat for each month in which something happened, and a flat line for the others. */
const beats = (counts: number[]): string =>
  counts
    .map((count, index) => {
      const x = index * STEP + STEP / 2;
      const high = peak(count);
      if (!high) return `H${x + STEP / 2}`;
      return `H${x - 26}l7 -6 6 6h5l8 ${-high} 9 ${high + 16} 7 -22 5 6H${x + STEP / 2}`;
    })
    .join('');

/** The last twelve months as a heartbeat. Every record and visit is a mark on it that opens it. */
export function HealthLine({ events }: { events: LineEvent[] }) {
  const scroller = useRef<HTMLDivElement>(null);
  useEffect(() => {
    // On a phone the line is wider than the screen: start at today, not a year ago.
    const box = scroller.current;
    if (box) box.scrollLeft = box.scrollWidth;
  }, []);

  const today = todayKey();
  const columns = months().map((month) => ({
    ...month,
    events: events
      .filter(({ date }) => date.startsWith(month.key))
      .sort((a, b) => a.date.localeCompare(b.date)),
  }));
  const path = `M0 ${BASE}${beats(columns.map((column) => column.events.length))}`;
  const now = MONTHS_BACK * STEP + (Number(today.slice(8)) / 31) * STEP;

  return (
    <div className="line" ref={scroller} role="group" aria-label="Your last twelve months">
      <div className="line-track">
        <svg
          viewBox={`0 0 ${MONTHS * STEP} 80`}
          preserveAspectRatio="none"
          aria-hidden="true"
          focusable="false"
        >
          <path className="line-base" d={path} />
          <path className="line-draw" d={path} pathLength="1" />
          <path className="line-pulse" d={path} pathLength="100" />
        </svg>
        <span
          className="line-now"
          style={{ left: `${(now / (MONTHS * STEP)) * 100}%` }}
          aria-hidden="true"
        />
        <ol>
          {columns.map(({ key, label, year, events: found }, index) => {
            // The rest is behind a link to the records, so the visits are kept.
            const visitsFirst = [...found].sort(
              (a, b) => Number(b.kind === 'Visit') - Number(a.kind === 'Visit'),
            );
            const shown = found.length > PINS ? visitsFirst.slice(0, PINS - 1) : found;
            return (
              <li
                key={key}
                className={index < 2 ? 'at-start' : index > MONTHS - 3 ? 'at-end' : undefined}
                style={{ '--n': index, '--peak': `${peak(found.length)}px` } as CSSProperties}
              >
                {found.length > shown.length && (
                  <Link
                    className="pin pin-more"
                    to={PATIENT_ROUTES.records}
                    aria-label={`${found.length - shown.length} more in ${label}`}
                  >
                    +{found.length - shown.length}
                  </Link>
                )}
                {shown.map((event) => (
                  <button
                    key={event.id}
                    type="button"
                    className="pin"
                    data-kind={event.kind}
                    aria-label={`${event.title}, ${showDay(event.date)}`}
                    onClick={event.open}
                  >
                    <Icon name={event.icon} />
                    <span className="pin-tip" aria-hidden="true">
                      <b>{event.title}</b>
                      {showDay(event.date)}
                    </span>
                  </button>
                ))}
                <small>
                  {label} {year}
                </small>
              </li>
            );
          })}
        </ol>
      </div>
    </div>
  );
}
