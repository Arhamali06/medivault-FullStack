import { useEffect, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { PatientAvatar } from '../../../components/doctor/ui/Avatars';
import { Pagination, paginate } from '../../../components/doctor/ui/Pagination';
import { Icon } from '../../../components/patient/icons/Icon';
import { useDoctor } from '../../../context/DoctorStore';
import { PatientFile } from './PatientFile';
import './records.css';

const PATIENTS_PER_PAGE = 8;

export default function RecordsPage() {
  const [params, setParams] = useSearchParams();
  const { patients, records } = useDoctor();
  const [query, setQuery] = useState('');
  const requested = params.get('patient') ?? '';
  // Only My Patients: an id of anybody else in the address is ignored.
  const selected = patients.find((patient) => patient.id === requested) ?? patients[0];

  const term = query.trim().toLowerCase();
  const matching = patients.filter((patient) =>
    `${patient.name} ${patient.pid}`.toLowerCase().includes(term),
  );
  const pageOf = (id: string) =>
    Math.floor(
      Math.max(
        0,
        matching.findIndex((item) => item.id === id),
      ) / PATIENTS_PER_PAGE,
    ) + 1;
  const [page, setPage] = useState(() => pageOf(requested));
  const { current, rows } = paginate(matching, page, PATIENTS_PER_PAGE);

  // Opened for another patient (header search): show the page of the list this patient is on.
  const lastRequested = useRef(requested);
  useEffect(() => {
    if (lastRequested.current === requested) return;
    lastRequested.current = requested;
    if (!requested || rows.some((patient) => patient.id === requested)) return;
    setQuery('');
    const index = patients.findIndex((patient) => patient.id === requested);
    setPage(Math.floor(Math.max(0, index) / PATIENTS_PER_PAGE) + 1);
  }, [requested, rows, patients]);

  if (!selected) {
    return (
      <p className="page-empty">
        You have no patients yet. Records appear here after you accept an appointment and the
        patient shares them.
      </p>
    );
  }
  return (
    <>
      <div className="files">
        <aside className="card people" aria-label="Patients">
          <label className="tool">
            <Icon name="search" />
            <input
              aria-label="Search patients"
              placeholder="Search a patient"
              value={query}
              onChange={(event) => {
                setQuery(event.target.value);
                setPage(1);
              }}
            />
          </label>
          <ul className="rows">
            {rows.map((patient) => {
              const number = records.filter((record) => record.patientId === patient.id).length;
              return (
                <li key={patient.id} className={patient === selected ? 'is-on' : undefined}>
                  <button
                    type="button"
                    className="rows-main"
                    aria-pressed={patient === selected}
                    onClick={() =>
                      setParams(
                        { patient: patient.id },
                        { replace: true, preventScrollReset: true },
                      )
                    }
                  >
                    <PatientAvatar patient={patient} size={46} />
                    <span>
                      <b>{patient.name}</b>
                      <small>
                        {number
                          ? `${number} ${number === 1 ? 'record' : 'records'}`
                          : 'Nothing shared'}
                      </small>
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
          {!rows.length && <p className="panel-empty">No patients found.</p>}
          {matching.length > PATIENTS_PER_PAGE && (
            <Pagination
              compact
              page={current}
              pageSize={PATIENTS_PER_PAGE}
              total={matching.length}
              noun="patients"
              onChange={setPage}
            />
          )}
        </aside>
        <PatientFile key={selected.id} patient={selected} />
      </div>
      <p className="page-note">
        <Icon name="lock" />
        You only see what patients share with you. They can end this at any time.
      </p>
    </>
  );
}
