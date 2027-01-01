import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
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
import { ageOf } from '../../../utils/schedule';
import { SharedSheets } from './SharedSheets';

type View = 'records' | 'history' | 'requests' | 'notes';
/** How many of the newest records "Summarize with AI" starts with. */
const NEWEST = 3;

/** Everything a doctor may read about one patient. */
export function PatientFile({ patient }: { patient: DoctorPatient }) {
  const navigate = useNavigate();
  const { records, requests, visits } = useDoctor();
  const [view, setView] = useState<View>('records');
  const own = records
    .filter((record) => record.patientId === patient.id)
    .sort((a, b) => b.recordDate.localeCompare(a.recordDate));
  const waiting = requests.some(
    (item) => item.patientId === patient.id && requestStatusOf(item, visits) === 'Pending',
  );
  const newest = own.slice(0, NEWEST).map((record) => encodeURIComponent(record.id));

  return (
    <section className="patient-file" aria-label={`Records of ${patient.name}`}>
      <div className="card panel file-head">
        <header className="person-head">
          <PatientAvatar patient={patient} size={64} />
          <div>
            <h2>{patient.name}</h2>
            <p>
              {ageOf(patient.dateOfBirth)} years, {patient.gender || 'gender not provided'},{' '}
              {patient.pid}
              {patient.address && `, ${patient.address}`}
            </p>
          </div>
          {patient.status !== 'Active' && <PatientStatusTag status={patient.status} />}
          <button
            type="button"
            className="page-btn is-main"
            disabled={!newest.length}
            onClick={() => navigate(`${DOCTOR_ROUTES.assistant}?reports=${newest.join(',')}`)}
          >
            <Icon name="spark" /> Summarize with AI
          </button>
        </header>
        <Chips<View>
          label="Parts of the file"
          value={view}
          options={[
            { value: 'records', label: 'Records', count: own.length },
            { value: 'history', label: 'Medical history' },
            { value: 'requests', label: 'Requests', waiting },
            { value: 'notes', label: 'Your notes' },
          ]}
          onChange={setView}
        />
      </div>
      <div className="person-parts" key={view}>
        {view === 'records' ? (
          <SharedSheets records={own} />
        ) : (
          <div className="card panel file-part">
            {view === 'history' && <SharedHistory patientId={patient.id} />}
            {view === 'requests' && <RecordRequests patientId={patient.id} />}
            {view === 'notes' && (
              <>
                <DoctorNotes patient={patient} />
                <Timeline patientId={patient.id} />
              </>
            )}
          </div>
        )}
      </div>
    </section>
  );
}
