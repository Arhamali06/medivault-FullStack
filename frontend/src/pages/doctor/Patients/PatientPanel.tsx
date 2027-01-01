import { useState } from 'react';
import { Link } from 'react-router-dom';
import { PatientAvatar } from '../../../components/doctor/ui/Avatars';
import { PatientStatusTag } from '../../../components/doctor/ui/Bits';
import { DoctorNotes } from '../../../components/doctor/ui/DoctorNotes';
import { RecordRequests } from '../../../components/doctor/ui/RecordRequests';
import { SharedHistory } from '../../../components/doctor/ui/SharedHistory';
import { Timeline } from '../../../components/doctor/ui/Timeline';
import { Icon } from '../../../components/patient/icons/Icon';
import { Chips } from '../../../components/patient/ui/Chips';
import { useDoctor } from '../../../context/DoctorStore';
import { DOCTOR_ROUTES } from '../../../routes/paths';
import type { DoctorPatient } from '../../../types/doctor';
import { requestStatusOf } from '../../../utils/careStatus';
import { showDay, untilDay } from '../../../utils/dates';
import { recordIcon } from '../../../utils/recordQuestions';
import { ageOf, nextVisitOf } from '../../../utils/schedule';

type View = 'profile' | 'history' | 'records';
const SHOWN = 5;

/** Everything about the patient who is chosen in the list. */
export function PatientPanel({ patient }: { patient: DoctorPatient }) {
  const { records, requests, visits, openModal } = useDoctor();
  const [view, setView] = useState<View>('profile');
  const own = records
    .filter((record) => record.patientId === patient.id)
    .sort((a, b) => b.recordDate.localeCompare(a.recordDate));
  const next = nextVisitOf(patient.id, visits);
  const waiting = requests.some(
    (item) => item.patientId === patient.id && requestStatusOf(item, visits) === 'Pending',
  );

  return (
    <aside
      className="card panel person"
      id="patient-panel"
      aria-label={`Profile of ${patient.name}`}
    >
      <header className="person-head">
        <PatientAvatar patient={patient} size={76} />
        <div>
          <h2>{patient.name}</h2>
          <p>
            {ageOf(patient.dateOfBirth)} years, {patient.gender || 'gender not provided'},{' '}
            {patient.pid}
          </p>
        </div>
        <PatientStatusTag status={patient.status} />
      </header>

      <p className={next ? 'person-next' : 'person-next is-none'}>
        <Icon name="cal" />
        <span>
          {next ? (
            <>
              <b>
                {untilDay(next.date)}, {next.time}
              </b>{' '}
              {next.type}
            </>
          ) : (
            'No visit is planned.'
          )}
        </span>
        <button
          type="button"
          className="page-btn small"
          onClick={() => openModal({ kind: 'book', patientId: patient.id })}
        >
          Book a visit
        </button>
      </p>

      <Chips<View>
        label="Patient details"
        value={view}
        options={[
          { value: 'profile', label: 'Profile' },
          { value: 'history', label: 'Medical history' },
          { value: 'records', label: 'Records', count: own.length, waiting },
        ]}
        onChange={setView}
      />

      <div className="person-parts" key={view}>
        {view === 'profile' && (
          <>
            <section className="part">
              <h3>Contact</h3>
              <ul className="contact">
                <li>
                  <Icon name="phone" />
                  {patient.phone ? (
                    <a href={`tel:${patient.phone.replace(/\s/g, '')}`}>{patient.phone}</a>
                  ) : (
                    'No phone number yet'
                  )}
                </li>
                <li>
                  <Icon name="mail" />
                  <a href={`mailto:${patient.email}`}>{patient.email}</a>
                </li>
                <li>
                  <Icon name="pin" />
                  {patient.address || 'No address yet'}
                </li>
              </ul>
            </section>
            <DoctorNotes patient={patient} />
            <Timeline patientId={patient.id} />
          </>
        )}
        {view === 'history' && <SharedHistory patientId={patient.id} />}
        {view === 'records' && (
          <>
            <section className="part">
              <div className="panel-head">
                <h3>Shared with you</h3>
                <Link className="page-link" to={`${DOCTOR_ROUTES.records}?patient=${patient.id}`}>
                  Open all <Icon name="arr" />
                </Link>
              </div>
              {own.length ? (
                <ul className="rows">
                  {own.slice(0, SHOWN).map((record) => (
                    <li key={record.id} data-kind={record.category}>
                      <button
                        type="button"
                        className="rows-main"
                        onClick={() => openModal({ kind: 'record', id: record.id })}
                      >
                        <span className="kind-icon">
                          <Icon name={recordIcon(record.category)} />
                        </span>
                        <span>
                          <b>{record.title}</b>
                          <small>{showDay(record.recordDate)}</small>
                        </span>
                      </button>
                    </li>
                  ))}
                </ul>
              ) : (
                <p>This patient has not shared any records with you.</p>
              )}
            </section>
            <RecordRequests patientId={patient.id} />
          </>
        )}
      </div>
    </aside>
  );
}
