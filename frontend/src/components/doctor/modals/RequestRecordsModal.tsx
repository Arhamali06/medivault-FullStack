import { useState } from 'react';
import { useDoctor } from '../../../context/DoctorStore';
import { useSend } from '../../../hooks/useSend';
import {
  HISTORY_CATEGORY,
  MAX_REQUEST_TEXT,
  REQUEST_CATEGORIES,
} from '../../../services/clinic/requests';
import { recordIcon } from '../../../utils/recordQuestions';
import { byTime, formatDay, statusOf } from '../../../utils/schedule';
import { Field, FormActions, FormError, Pick } from '../../dialog/Form';
import { Dropdown } from '../../patient/ui/Dropdown';
import { Modal } from '../../patient/ui/Modal';

/** Asks one patient for kinds of records. What the patient has is not shown here. */
export function RequestRecordsModal({
  patientId,
  visitId,
}: {
  patientId: string;
  visitId?: string;
}) {
  const { patientById, visits, askForRecords, closeModal, notify } = useDoctor();
  const upcoming = visits
    .filter((visit) => visit.patientId === patientId && statusOf(visit) === 'Confirmed')
    .sort(byTime);
  const [categories, setCategories] = useState<string[]>([]);
  const [detail, setDetail] = useState('');
  const [reason, setReason] = useState('');
  const [appointmentId, setAppointmentId] = useState(visitId ?? upcoming[0]?.id ?? '');
  const patient = patientById(patientId);
  const { error, busy, submit, clearError } = useSend(async () => {
    const problem = await askForRecords({ patientId, categories, detail, reason, appointmentId });
    if (problem) return problem;
    closeModal();
    notify(`Request sent to ${patient?.name}.`);
    return null;
  });
  if (!patient) return null;

  return (
    <Modal
      title="Request medical records"
      note={`${patient.name} chooses what to share, or declines. You see nothing until then.`}
      icon="folder"
      onClose={closeModal}
    >
      <form onSubmit={submit} onChange={clearError} noValidate>
        <Field label="What do you need?" group>
          <div className="picks">
            {REQUEST_CATEGORIES.map((category) => (
              <Pick
                key={category}
                icon={category === HISTORY_CATEGORY ? 'heart' : recordIcon(category)}
                kind={category}
                title={category}
                checked={categories.includes(category)}
                onChange={(checked) =>
                  setCategories((current) =>
                    checked ? [...current, category] : current.filter((item) => item !== category),
                  )
                }
              />
            ))}
          </div>
        </Field>
        <Field label="Details" optional>
          <input
            maxLength={MAX_REQUEST_TEXT}
            placeholder="For example: ECG from the last 6 months"
            value={detail}
            onChange={(event) => setDetail(event.target.value)}
          />
        </Field>
        <Field label="Reason" count={[reason.length, MAX_REQUEST_TEXT]}>
          <textarea
            rows={3}
            maxLength={MAX_REQUEST_TEXT}
            placeholder="Tell the patient why you need these records"
            value={reason}
            onChange={(event) => setReason(event.target.value)}
          />
        </Field>
        {upcoming.length > 0 && (
          <Field label="Needed for" group>
            <Dropdown
              className="dropdown-modal"
              ariaLabel="Appointment the records are needed for"
              value={appointmentId}
              options={[
                ...upcoming.map((visit) => ({
                  label: `Appointment on ${formatDay(visit.date)} at ${visit.time}`,
                  value: visit.id,
                })),
                { label: 'No particular appointment', value: '' },
              ]}
              onChange={(value) => {
                setAppointmentId(value);
                clearError();
              }}
            />
          </Field>
        )}
        <FormError text={error} />
        <FormActions submit="Send request" busy={busy} onCancel={closeModal} />
      </form>
    </Modal>
  );
}
