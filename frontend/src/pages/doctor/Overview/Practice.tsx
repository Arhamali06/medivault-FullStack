import { useState, type CSSProperties } from 'react';
import { Chips } from '../../../components/patient/ui/Chips';
import { Figures } from '../../../components/staff/Figures';
import { useDoctor } from '../../../context/DoctorStore';
import { DOCTOR_ROUTES } from '../../../routes/paths';
import type { Visit } from '../../../types/doctor';
import { dateKeyFromToday, todayKey } from '../../../utils/dates';
import { isUpcomingVisit, statusOf } from '../../../utils/schedule';

const PERIODS = [
  { value: '7', label: '7 days' },
  { value: '30', label: '30 days' },
  { value: '365', label: '12 months' },
];

/** Patients, visits and attendance, and what became of all appointments so far. */
export function Practice({ booked }: { booked: Visit[] }) {
  const { patients, visits } = useDoctor();
  const [period, setPeriod] = useState('30');

  const since = dateKeyFromToday(-Number(period));
  const held = booked.filter((visit) => visit.date > since && visit.date <= todayKey());
  const attended = held.filter((visit) => statusOf(visit) === 'Completed').length;
  const missed = held.filter((visit) => visit.status === 'No-show').length;
  const added = patients.filter((patient) => patient.since > since).length;

  const parts = [
    {
      label: 'Completed',
      tone: 'green',
      count: visits.filter((visit) => statusOf(visit) === 'Completed').length,
    },
    { label: 'Upcoming', tone: 'blue', count: visits.filter(isUpcomingVisit).length },
    {
      label: 'Cancelled',
      tone: 'red',
      count: visits.filter((visit) => visit.status === 'Cancelled').length,
    },
  ];

  return (
    <section className="card panel practice page-reveal">
      <div className="page-head">
        <h2>Your practice</h2>
        <Chips label="Period" value={period} options={PERIODS} onChange={setPeriod} />
      </div>
      <Figures
        figures={[
          {
            label: 'Patients',
            value: patients.length,
            hint: `${added} new in this period`,
            to: DOCTOR_ROUTES.patients,
          },
          { label: 'Visits', value: held.length, hint: 'in this period, until today' },
          {
            label: 'Attendance',
            value: attended + missed ? Math.round((attended / (attended + missed)) * 100) : '-',
            unit: attended + missed ? '%' : undefined,
            hint: missed ? `${missed} did not come` : 'Nobody missed a visit',
          },
        ]}
      />
      <div className="parts">
        <p>All appointments so far</p>
        <div className="parts-bar" aria-hidden="true">
          {parts.map(
            ({ label, tone, count }) =>
              count > 0 && (
                <i key={label} data-tone={tone} style={{ '--part': count } as CSSProperties} />
              ),
          )}
        </div>
        <ul>
          {parts.map(({ label, tone, count }) => (
            <li key={label}>
              <i data-tone={tone} /> {label} <b>{count}</b>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
