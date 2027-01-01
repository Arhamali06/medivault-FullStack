import { useState, type CSSProperties } from 'react';
import { ActionMenu } from '../../../components/doctor/ui/ActionMenu';
import { PatientAvatar } from '../../../components/doctor/ui/Avatars';
import { VisitStatusTag } from '../../../components/doctor/ui/Bits';
import { Pagination, paginate } from '../../../components/doctor/ui/Pagination';
import { Icon } from '../../../components/patient/icons/Icon';
import { Chips } from '../../../components/patient/ui/Chips';
import { useDoctor } from '../../../context/DoctorStore';
import { useVisitActions } from '../../../hooks/useVisitActions';
import { byTime, formatDay, statusOf } from '../../../utils/schedule';

const ALL = 'All';
const STATUSES = [
  'Requested',
  'Confirmed',
  'Completed',
  'Cancelled',
  'Rejected',
  'No-show',
  'Expired',
];
const PAGE_SIZE = 10;

/** Every appointment of this doctor, newest first. `pendingOnly` starts with the open requests. */
export function AllAppointments({ pendingOnly }: { pendingOnly?: boolean }) {
  const { visits, patientById, openModal } = useDoctor();
  const { menuFor } = useVisitActions();
  const [query, setQuery] = useState('');
  const [status, setStatus] = useState(pendingOnly ? 'Requested' : ALL);
  const [page, setPage] = useState(1);

  const term = query.trim().toLowerCase();
  const found = visits.filter((visit) => {
    const patient = patientById(visit.patientId);
    return `${patient?.name} ${patient?.pid} ${visit.type} ${visit.reason} ${formatDay(visit.date)}`
      .toLowerCase()
      .includes(term);
  });
  const countOf = (value: string) => found.filter((visit) => statusOf(visit) === value).length;
  const matching = found
    .filter((visit) => status === ALL || statusOf(visit) === status)
    .sort((a, b) => byTime(b, a));
  const { current, rows } = paginate(matching, page, PAGE_SIZE);

  return (
    <>
      <div className="card tools">
        <label className="tool tool-search">
          <Icon name="search" />
          <input
            aria-label="Search appointments"
            placeholder="Search by patient, visit type or date"
            value={query}
            onChange={(event) => {
              setQuery(event.target.value);
              setPage(1);
            }}
          />
        </label>
        <Chips
          label="Status"
          value={status}
          options={[
            { value: ALL, count: found.length },
            // Only what is there, so the row stays short.
            ...STATUSES.map((value) => ({ value, count: countOf(value) })).filter(
              ({ value, count }) => count || value === status,
            ),
          ]}
          onChange={(value) => {
            setStatus(value);
            setPage(1);
          }}
        />
      </div>
      {rows.length ? (
        <div className="card panel">
          <ul className="rows visit-rows" key={`${status} ${current}`}>
            {rows.map((visit, index) => {
              const patient = patientById(visit.patientId);
              return (
                patient && (
                  <li key={visit.id} style={{ '--n': index } as CSSProperties}>
                    <button
                      type="button"
                      className="rows-main"
                      onClick={() => openModal({ kind: 'visit', id: visit.id })}
                    >
                      <PatientAvatar patient={patient} size={44} />
                      <span>
                        <b>{patient.name}</b>
                        <small>{visit.reason || visit.type}</small>
                      </span>
                      <span className="visit-rows-when">
                        <b>{formatDay(visit.date)}</b>
                        <small>
                          {visit.time}, {visit.type}
                        </small>
                      </span>
                    </button>
                    <VisitStatusTag visit={visit} />
                    <ActionMenu label={`Actions for ${patient.name}`} items={menuFor(visit)} />
                  </li>
                )
              );
            })}
          </ul>
          <Pagination
            page={current}
            pageSize={PAGE_SIZE}
            total={matching.length}
            noun="appointments"
            onChange={setPage}
          />
        </div>
      ) : (
        <p className="page-empty">
          {visits.length ? 'No appointment matches your search.' : 'You have no appointments yet.'}
        </p>
      )}
    </>
  );
}
