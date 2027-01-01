import { useMemo, useState, type CSSProperties } from 'react';
import { useNavigate } from 'react-router-dom';
import { Icon } from '../../../components/patient/icons/Icon';
import type { IconName } from '../../../components/patient/icons/iconNames';
import { Chips } from '../../../components/patient/ui/Chips';
import { useApp } from '../../../context/AppStore';
import { PATIENT_ROUTES } from '../../../routes/paths';
import { isPastAppointment } from '../../../utils/careStatus';
import { fromDateKey } from '../../../utils/dates';
import { recordIcon } from '../../../utils/recordQuestions';

interface Moment {
  id: string;
  date: string;
  icon: IconName;
  kind: string;
  title: string;
  text: string;
  open: () => void;
}

const ALL = 'All';
const VISITS = 'Visits';

/** Every record and every visit on one line, newest first. */
export function Timeline() {
  const { records, appointments, openModal } = useApp();
  const navigate = useNavigate();
  const [selected, setSelected] = useState(ALL);

  const moments = useMemo<Moment[]>(
    () =>
      [
        ...records.map((record) => ({
          id: record.id,
          date: record.recordDate,
          icon: recordIcon(record.category),
          kind: record.category as string,
          title: record.title,
          text: record.provider,
          open: () => openModal({ kind: 'record', id: record.id }),
        })),
        ...appointments.filter(isPastAppointment).map((visit) => ({
          id: visit.id,
          date: visit.date,
          icon: 'steth' as const,
          kind: VISITS,
          title: `Visit to ${visit.doctorName}`,
          text: [visit.specialty, visit.hospital].filter(Boolean).join(', '),
          open: () =>
            navigate(`${PATIENT_ROUTES.appointments}?appointment=${encodeURIComponent(visit.id)}`),
        })),
      ].sort((a, b) => b.date.localeCompare(a.date)),
    [records, appointments, openModal, navigate],
  );
  const kinds = [...new Set(moments.map(({ kind }) => kind))];
  // Falls back to everything when the last record of the chosen type is deleted.
  const chosen = kinds.includes(selected) ? selected : ALL;
  const shown = moments.filter(({ kind }) => chosen === ALL || kind === chosen);

  return (
    <section className="card life">
      <div className="page-head">
        <h2>Timeline</h2>
        {kinds.length > 1 && (
          <Chips
            label="Filter the timeline"
            value={chosen}
            options={[
              { value: ALL, count: moments.length },
              ...kinds.map((value) => ({
                value,
                count: moments.filter(({ kind }) => kind === value).length,
              })),
            ]}
            onChange={setSelected}
          />
        )}
      </div>
      {shown.length ? (
        <ol key={chosen}>
          {shown.map(({ id, date, icon, kind, title, text, open }, index) => {
            const day = fromDateKey(date);
            const year = date.slice(0, 4);
            return (
              <li key={id} data-kind={kind} style={{ '--n': Math.min(index, 10) } as CSSProperties}>
                {year !== shown[index - 1]?.date.slice(0, 4) && <h3>{year}</h3>}
                <button type="button" onClick={open}>
                  <time dateTime={date}>
                    {day.toLocaleDateString('en-GB', { day: '2-digit', month: 'short' })}
                  </time>
                  <Icon name={icon} />
                  <span>
                    <b>{title}</b>
                    <small>{text}</small>
                  </span>
                  <Icon name="arr" />
                </button>
              </li>
            );
          })}
        </ol>
      ) : (
        <p className="page-empty">Your records and visits will stand here in order.</p>
      )}
    </section>
  );
}
