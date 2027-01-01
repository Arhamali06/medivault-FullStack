import { usePatientDocumentScope } from '../hooks/usePatientDocumentScope';
import type { Role } from '../types/auth';

/** Number of items in the menu of each dashboard. */
const MENU: Record<Role, number> = { patient: 7, doctor: 5, admin: 8 };
const CARDS = 3;

const times = (count: number) => Array.from({ length: count }, (_, index) => index);

const MenuLines = ({ count }: { count: number }) => (
  <div className="nav">
    {times(count).map((index) => (
      <div className="sk-link" key={index}>
        <i className="sk sk-icon" />
        <i className="sk sk-line" style={{ width: `${54 + ((index * 23) % 34)}%` }} />
      </div>
    ))}
  </div>
);

const Rows = ({ count }: { count: number }) => (
  <div className="card sk-card">
    <i className="sk sk-line sk-title" />
    {times(count).map((index) => (
      <div className="sk-row" key={index}>
        <i className="sk sk-round" />
        <div>
          <i className="sk sk-line" style={{ width: `${72 - ((index * 17) % 30)}%` }} />
          <i className="sk sk-line sk-small" />
        </div>
      </div>
    ))}
  </div>
);

/** The outline of a dashboard, in the same frame as the real one, while its data is loading. */
export function DashboardSkeleton({ role }: { role: Role }) {
  usePatientDocumentScope(); // switches on the shared dashboard styles (body.mv-patient)
  return (
    <div className="app sk-app" role="status">
      <span className="sk-label">Loading your dashboard</span>
      <aside className="side" aria-hidden="true">
        <div className="side-head">
          <i className="sk sk-logo" />
          <div className="sk-name">
            <i className="sk sk-line sk-small" />
            <i className="sk sk-line" />
          </div>
        </div>
        <MenuLines count={MENU[role]} />
        <MenuLines count={2} />
      </aside>
      <div className="main" aria-hidden="true">
        <div className="top">
          <div className="ttl">
            <i className="sk sk-line sk-heading" />
          </div>
          <i className="sk sk-search" />
          <i className="sk sk-bell" />
          <i className="sk sk-user" />
        </div>
        <div className="sk sk-hero" />
        <div className="sk-cards">
          {times(CARDS).map((index) => (
            <div className="card sk-card sk-stat" key={index}>
              <i className="sk sk-round" />
              <div>
                <i className="sk sk-line" />
                <i className="sk sk-line sk-number" />
              </div>
            </div>
          ))}
        </div>
        <div className="sk-columns">
          <Rows count={4} />
          <Rows count={4} />
        </div>
      </div>
    </div>
  );
}
