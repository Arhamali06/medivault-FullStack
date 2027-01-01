import { useState, type CSSProperties } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { ActionMenu, type MenuItem } from '../../../components/doctor/ui/ActionMenu';
import { PatientAvatar } from '../../../components/doctor/ui/Avatars';
import { PatientStatusTag } from '../../../components/doctor/ui/Bits';
import { Pagination, paginate } from '../../../components/doctor/ui/Pagination';
import { Icon } from '../../../components/patient/icons/Icon';
import { Chips } from '../../../components/patient/ui/Chips';
import { Dropdown } from '../../../components/patient/ui/Dropdown';
import { useDoctor } from '../../../context/DoctorStore';
import { DOCTOR_ROUTES } from '../../../routes/paths';
import type { DoctorPatient } from '../../../types/doctor';
import { ageOf, formatDay, lastVisitOf, nextVisitOf } from '../../../utils/schedule';
import { PatientPanel } from './PatientPanel';
import './patients.css';

const PAGE_SIZE = 8;
const ALL = 'All';
const ALL_CONDITIONS = 'All conditions';
const STATUSES = ['Active', 'Follow-up', 'Inactive'] as const;

export default function PatientsPage() {
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const { patients, visits, saveNote, openModal, notify } = useDoctor();
  const [query, setQuery] = useState('');
  const [status, setStatus] = useState(ALL);
  const [condition, setCondition] = useState(ALL_CONDITIONS);
  const [page, setPage] = useState(1);

  const term = query.trim().toLowerCase();
  const found = patients.filter(
    (patient) =>
      (condition === ALL_CONDITIONS || patient.conditions.includes(condition)) &&
      `${patient.name} ${patient.pid} ${patient.conditions.join(' ')}`.toLowerCase().includes(term),
  );
  const matching = found.filter((patient) => status === ALL || patient.status === status);
  const { current, rows } = paginate(matching, page, PAGE_SIZE);
  // Only My Patients: an id of anybody else in the address is ignored.
  const requested = params.get('patient');
  const selected = patients.find((patient) => patient.id === requested) ?? rows[0];
  const conditions = [...new Set(patients.flatMap((patient) => patient.conditions))].sort();

  const select = (patient: DoctorPatient) => {
    setParams({ patient: patient.id }, { replace: true, preventScrollReset: true });
    // On narrow screens the profile is below the list, so bring it into view.
    if (window.matchMedia('(max-width: 1100px)').matches) {
      document.getElementById('patient-panel')?.scrollIntoView({ behavior: 'smooth' });
    }
  };
  const filter = (apply: () => void) => {
    apply();
    setPage(1);
    setParams({}, { replace: true, preventScrollReset: true });
  };

  const menuFor = (patient: DoctorPatient): MenuItem[] => {
    const nextStatus = patient.status === 'Inactive' ? 'Active' : 'Inactive';
    return [
      {
        label: 'View records',
        icon: 'folder',
        onSelect: () => navigate(`${DOCTOR_ROUTES.records}?patient=${patient.id}`),
      },
      {
        label: 'Book a visit',
        icon: 'cal',
        onSelect: () => openModal({ kind: 'book', patientId: patient.id }),
      },
      {
        label: 'Edit my notes',
        icon: 'pen',
        onSelect: () => openModal({ kind: 'patient-form', id: patient.id }),
      },
      {
        label: `Mark as ${nextStatus.toLowerCase()}`,
        icon: nextStatus === 'Active' ? 'okc' : 'ban',
        onSelect: async () => {
          notify(
            (await saveNote(patient.id, { status: nextStatus })) ??
              `${patient.name} is now ${nextStatus.toLowerCase()}.`,
          );
        },
      },
    ];
  };
  const visitText = (patient: DoctorPatient) => {
    const next = nextVisitOf(patient.id, visits);
    if (next) return { title: formatDay(next.date), text: `Next visit, ${next.time}` };
    const last = lastVisitOf(patient.id, visits);
    return last ? { title: formatDay(last), text: 'Last visit' } : { title: '-', text: 'No visit' };
  };

  if (!patients.length) {
    return (
      <p className="page-empty">
        You have no patients yet. Everybody whose appointment request you accept appears here.
      </p>
    );
  }
  return (
    <>
      <div className="card tools">
        <label className="tool tool-search">
          <Icon name="search" />
          <input
            aria-label="Search patients"
            placeholder="Search by name, ID or condition"
            value={query}
            onChange={(event) => filter(() => setQuery(event.target.value))}
          />
        </label>
        {conditions.length > 0 && (
          <div className="tool">
            <Dropdown
              ariaLabel="Condition"
              value={condition}
              options={[ALL_CONDITIONS, ...conditions].map((value) => ({ label: value, value }))}
              onChange={(value) => filter(() => setCondition(value))}
            />
          </div>
        )}
        <Chips
          label="Patient status"
          value={status}
          options={[
            { value: ALL, count: found.length },
            ...STATUSES.map((value) => ({
              value,
              count: found.filter((patient) => patient.status === value).length,
            })),
          ]}
          onChange={(value) => filter(() => setStatus(value))}
        />
      </div>

      <div className="patients">
        {rows.length ? (
          <section className="card panel" aria-label="Patients">
            <ul className="rows patient-rows" key={`${status} ${condition} ${current}`}>
              {rows.map((patient, index) => {
                const visit = visitText(patient);
                return (
                  <li
                    key={patient.id}
                    className={patient === selected ? 'is-on' : undefined}
                    style={{ '--n': index } as CSSProperties}
                  >
                    <button
                      type="button"
                      className="rows-main"
                      aria-pressed={patient === selected}
                      onClick={() => select(patient)}
                    >
                      <PatientAvatar patient={patient} size={48} />
                      <span>
                        <b>{patient.name}</b>
                        <small>
                          {ageOf(patient.dateOfBirth)} years, {patient.pid}
                        </small>
                      </span>
                      <span className="patient-visit">
                        <b>{visit.title}</b>
                        <small>{visit.text}</small>
                      </span>
                    </button>
                    <span className="patient-tag">
                      {patient.status !== 'Active' && <PatientStatusTag status={patient.status} />}
                    </span>
                    <ActionMenu
                      label={`More actions for ${patient.name}`}
                      items={menuFor(patient)}
                    />
                  </li>
                );
              })}
            </ul>
            <Pagination
              page={current}
              pageSize={PAGE_SIZE}
              total={matching.length}
              noun="patients"
              onChange={(next) => {
                setPage(next);
                setParams({}, { replace: true, preventScrollReset: true });
              }}
            />
          </section>
        ) : (
          <div className="page-empty">
            <p>No patient matches your search.</p>
            <button
              type="button"
              className="page-btn small"
              onClick={() =>
                filter(() => {
                  setQuery('');
                  setStatus(ALL);
                  setCondition(ALL_CONDITIONS);
                })
              }
            >
              Show everybody
            </button>
          </div>
        )}
        {selected && <PatientPanel key={selected.id} patient={selected} />}
      </div>
    </>
  );
}
