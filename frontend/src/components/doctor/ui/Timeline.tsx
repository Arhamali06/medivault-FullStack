import { useState } from 'react';
import { usePatientTimeline } from '../../../hooks/usePatientTimeline';
import { formatDay } from '../../../utils/schedule';

const PREVIEW = 4;

/** What happened with one patient, newest first. */
export function Timeline({ patientId }: { patientId: string }) {
  const items = usePatientTimeline(patientId);
  const [all, setAll] = useState(false);
  return (
    <section className="part">
      <div className="panel-head">
        <h3>What happened so far</h3>
        {items.length > PREVIEW && (
          <button type="button" className="page-link" onClick={() => setAll(!all)}>
            {all ? 'Show less' : `Show all ${items.length}`}
          </button>
        )}
      </div>
      {items.length ? (
        <ul className="past">
          {items.slice(0, all ? undefined : PREVIEW).map((item) => (
            <li key={item.id}>
              <small>{formatDay(item.date)}</small>
              {item.text}
            </li>
          ))}
        </ul>
      ) : (
        <p>Nothing yet.</p>
      )}
    </section>
  );
}
