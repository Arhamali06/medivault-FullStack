import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useDoctor } from '../../../context/DoctorStore';
import { useSend } from '../../../hooks/useSend';
import { useVisitActions } from '../../../hooks/useVisitActions';
import { DOCTOR_ROUTES } from '../../../routes/paths';
import type { VisitType } from '../../../types/doctor';
import { requestStatusOf } from '../../../utils/careStatus';
import {
  ageOf,
  closedReason,
  firstOpenDay,
  formatDay,
  slotsOn,
  statusOf,
  visitRange,
} from '../../../utils/schedule';
import { DayTime, longDay } from '../../dialog/DayTime';
import { Field, FormActions, FormError, Pick } from '../../dialog/Form';
import { Icon } from '../../patient/icons/Icon';
import { Modal } from '../../patient/ui/Modal';
import type { IconName } from '../../patient/icons/iconNames';
import { PatientAvatar } from '../ui/Avatars';
import { VisitStatusTag } from '../ui/Bits';
import { PatientPicker } from './PatientPicker';

const VISIT_TYPES: { type: VisitType; icon: IconName }[] = [
  { type: 'Consultation', icon: 'steth' },
  { type: 'Follow-up', icon: 'hist' },
  { type: 'Routine Checkup', icon: 'heart' },
  { type: 'Lab Results Review', icon: 'flask' },
];
const MAX_REASON = 300;

export function VisitModal({ id }: { id: string }) {
  const { visits, requests, patientById, openModal, closeModal } = useDoctor();
  const { approve, reject, cancel } = useVisitActions();
  const navigate = useNavigate();
  const visit = visits.find((item) => item.id === id);
  const patient = visit && patientById(visit.patientId);
  if (!visit || !patient) return null;
  const status = statusOf(visit);
  const asked = requests.some(
    (item) => item.patientId === patient.id && requestStatusOf(item, visits) === 'Pending',
  );

  return (
    <Modal
      title="Appointment details"
      note={`${longDay(visit.date)}, ${visitRange(visit)}`}
      icon="cal"
      onClose={closeModal}
    >
      <div className="d-person">
        <PatientAvatar patient={patient} size={64} />
        <div>
          <b>{patient.name}</b>
          <small>
            {patient.pid} • {ageOf(patient.dateOfBirth)} years • {patient.gender}
          </small>
        </div>
        <VisitStatusTag visit={visit} />
      </div>
      <dl className="d-facts">
        <dt>Visit type</dt>
        <dd>{visit.type}</dd>
        <dt>Reason</dt>
        <dd>{visit.reason || 'Not provided'}</dd>
        {patient.since && (
          <>
            <dt>Phone</dt>
            <dd>{patient.phone || '-'}</dd>
            <dt>Conditions</dt>
            <dd>{patient.conditions.join(', ') || 'None recorded'}</dd>
          </>
        )}
      </dl>
      {!patient.since && (
        <p className="d-note">
          <Icon name="info" />
          Not one of your patients yet. Accepting a request adds them to My Patients.
        </p>
      )}
      {asked && (
        <p className="d-note">
          <Icon name="info" />
          You asked this patient for records and are waiting for an answer.
        </p>
      )}
      <div className="m-links">
        {patient.since && (
          <button
            type="button"
            className="m-btn small"
            onClick={() => {
              closeModal();
              navigate(`${DOCTOR_ROUTES.records}?patient=${encodeURIComponent(patient.id)}`);
            }}
          >
            <Icon name="folder" />
            Shared records
          </button>
        )}
        {status === 'Confirmed' && !asked && (
          <button
            type="button"
            className="m-btn small"
            onClick={() =>
              openModal({ kind: 'request-records', patientId: patient.id, visitId: id })
            }
          >
            <Icon name="plus" />
            Request records
          </button>
        )}
      </div>
      <div className="m-actions d-wrap">
        {status === 'Confirmed' && (
          <button type="button" className="m-btn is-red" onClick={() => cancel(visit)}>
            Cancel appointment
          </button>
        )}
        {status === 'Requested' && (
          <button type="button" className="m-btn is-red" onClick={() => reject(visit)}>
            Reject
          </button>
        )}
        {status !== 'Confirmed' && status !== 'Requested' && (
          <button type="button" className="m-btn primary" onClick={closeModal}>
            Close
          </button>
        )}
        {(status === 'Confirmed' || status === 'Requested') && (
          <button
            type="button"
            className="m-btn"
            onClick={() => openModal({ kind: 'reschedule', id })}
          >
            Reschedule
          </button>
        )}
        {status === 'Requested' && (
          <button
            type="button"
            className="m-btn primary"
            onClick={() => {
              closeModal();
              approve(visit);
            }}
          >
            Accept
          </button>
        )}
      </div>
    </Modal>
  );
}

/** The times of this doctor; `ignoreId` = the appointment that is being moved. */
function usePlan(ignoreId?: string) {
  const { availability, visits } = useDoctor();
  return (date: string) => ({
    slots: slotsOn(availability, visits, date, ignoreId),
    closed: date && closedReason(availability, date),
  });
}

export function BookModal({ patientId = '', date = '' }: { patientId?: string; date?: string }) {
  const { patients, availability, visits, bookVisit, closeModal, notify, patientById } =
    useDoctor();
  const planOf = usePlan();
  const [patient, setPatient] = useState(patientId);
  const [type, setType] = useState<VisitType>('Consultation');
  const [slot, setSlot] = useState(() => ({
    date: date || firstOpenDay(availability, visits),
    time: '',
  }));
  const [reason, setReason] = useState('');
  const name = patientById(patient)?.name;
  const { error, busy, submit, clearError } = useSend(async () => {
    if (!patient) return 'Choose a patient.';
    const problem = await bookVisit({ patientId: patient, ...slot, type, reason });
    if (problem) return problem;
    closeModal();
    notify(`Appointment booked with ${name}.`);
    return null;
  });

  return (
    <Modal
      title="Book appointment"
      note="It is confirmed at once, and the patient sees it in MediVault."
      icon="cal"
      size="wide"
      onClose={closeModal}
    >
      <form onSubmit={submit} onChange={clearError} noValidate>
        <div className="m-columns">
          <div>
            <Field label="Patient" group>
              <PatientPicker
                patients={patients}
                value={patient}
                onChange={(id) => {
                  setPatient(id);
                  clearError();
                }}
              />
            </Field>
            <Field label="Visit type" group>
              <div className="picks">
                {VISIT_TYPES.map((item) => (
                  <Pick
                    key={item.type}
                    type="radio"
                    name="visit-type"
                    icon={item.icon}
                    title={item.type}
                    checked={type === item.type}
                    onChange={() => setType(item.type)}
                  />
                ))}
              </div>
            </Field>
            <Field label="Reason" count={[reason.length, MAX_REASON]}>
              <textarea
                rows={3}
                maxLength={MAX_REASON}
                placeholder="What the visit is about"
                value={reason}
                onChange={(event) => setReason(event.target.value)}
              />
            </Field>
          </div>
          <div>
            <DayTime
              {...slot}
              planOf={planOf}
              onChange={(nextDate, time) => {
                setSlot({ date: nextDate, time });
                clearError();
              }}
            />
          </div>
        </div>
        <FormError text={error} />
        <FormActions submit="Book appointment" busy={busy} onCancel={closeModal}>
          <p className="m-sum" aria-live="polite">
            {slot.date && slot.time && (
              <>
                <b>
                  {longDay(slot.date)}, {slot.time}
                </b>
                {name && ` with ${name}`}
              </>
            )}
          </p>
        </FormActions>
      </form>
    </Modal>
  );
}

export function RescheduleModal({ id }: { id: string }) {
  const { visits, availability, patientById, rescheduleVisit, closeModal, notify } = useDoctor();
  const planOf = usePlan(id);
  const visit = visits.find((item) => item.id === id);
  const [slot, setSlot] = useState(() => ({ date: firstOpenDay(availability, visits), time: '' }));
  const { error, busy, submit, clearError } = useSend(async () => {
    const problem = await rescheduleVisit(id, slot.date, slot.time);
    if (problem) return problem;
    closeModal();
    notify(`Appointment moved to ${formatDay(slot.date)} at ${slot.time}.`);
    return null;
  });
  const patient = visit && patientById(visit.patientId);
  if (!visit) return null;

  return (
    <Modal
      title="Reschedule appointment"
      note={
        visit.status === 'Requested'
          ? 'Choosing a new time also confirms the request.'
          : 'The patient is told about the new time.'
      }
      icon="clock"
      onClose={closeModal}
    >
      <form onSubmit={submit} onChange={clearError} noValidate>
        {patient && (
          <div className="who is-chosen">
            <PatientAvatar patient={patient} size={46} />
            <span>
              <b>{patient.name}</b>
              <small>
                Now: {formatDay(visit.date)} at {visit.time}
              </small>
            </span>
          </div>
        )}
        <DayTime
          {...slot}
          planOf={planOf}
          onChange={(date, time) => {
            setSlot({ date, time });
            clearError();
          }}
        />
        <FormError text={error} />
        <FormActions submit="Save new time" busy={busy} onCancel={closeModal} />
      </form>
    </Modal>
  );
}
