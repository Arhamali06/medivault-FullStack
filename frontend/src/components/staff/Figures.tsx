import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { Icon } from '../patient/icons/Icon';
import { CountUp } from '../patient/ui/CountUp';

export interface Figure {
  label: string;
  value: number | string;
  /** Written small behind the number, such as "%". */
  unit?: string;
  hint?: ReactNode;
  /** Page this number is about. */
  to?: string;
  /** Marks a number that needs an answer. */
  waiting?: boolean;
}

/** Numbers beside each other in one strip, for doctors and administrators. */
export function Figures({ figures }: { figures: Figure[] }) {
  return (
    <ul className="figures">
      {figures.map(({ label, value, unit, hint, to, waiting }) => {
        const content = (
          <>
            <span>
              {label} {to && <Icon name="arr" />}
            </span>
            <b>
              {typeof value === 'number' ? <CountUp value={value} /> : value}
              {unit && <small>{unit}</small>}
            </b>
            {hint && <small>{hint}</small>}
          </>
        );
        return (
          <li key={label} className={waiting ? 'is-waiting' : undefined}>
            {to ? <Link to={to}>{content}</Link> : <div>{content}</div>}
          </li>
        );
      })}
    </ul>
  );
}
