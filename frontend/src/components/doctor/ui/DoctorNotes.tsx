import { useDoctor } from '../../../context/DoctorStore';
import type { DoctorPatient } from '../../../types/doctor';
import { Icon } from '../../patient/icons/Icon';

/** What this doctor wrote down about a patient. Nobody else sees it. */
export function DoctorNotes({ patient }: { patient: DoctorPatient }) {
  const { openModal } = useDoctor();
  return (
    <section className="part">
      <div className="panel-head">
        <h3>Your notes</h3>
        <button
          type="button"
          className="page-link"
          onClick={() => openModal({ kind: 'patient-form', id: patient.id })}
        >
          <Icon name="pen" /> Edit
        </button>
      </div>
      {patient.conditions.length > 0 && (
        <ul className="tags">
          {patient.conditions.map((item) => (
            <li key={item}>{item}</li>
          ))}
        </ul>
      )}
      <p>
        {patient.summary || (patient.conditions.length ? '' : 'You have not written anything yet.')}
      </p>
    </section>
  );
}
