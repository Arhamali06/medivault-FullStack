import { useState } from 'react';
import { useDoctor } from '../../../context/DoctorStore';
import { useSend } from '../../../hooks/useSend';
import type { PatientStatus } from '../../../types/doctor';
import { Field, FormActions, FormError, Pick } from '../../dialog/Form';
import { Modal } from '../../patient/ui/Modal';

const STATUSES: PatientStatus[] = ['Active', 'Follow-up', 'Inactive'];

/** The doctor's own notes about a patient. Personal details can only be changed by the patient. */
export function PatientFormModal({ id }: { id: string }) {
  const { patients, saveNote, closeModal, notify } = useDoctor();
  const patient = patients.find((item) => item.id === id);
  const [status, setStatus] = useState<PatientStatus>(patient?.status ?? 'Active');
  const [conditions, setConditions] = useState(patient?.conditions.join(', ') ?? '');
  const { error, busy, submit, clearError } = useSend(async () => {
    const list = conditions
      .split(',')
      .map((item) => item.trim())
      .filter(Boolean);
    const problem = await saveNote(id, { status, conditions: [...new Set(list)] });
    if (problem) return problem;
    closeModal();
    notify('Your notes were updated.');
    return null;
  });
  if (!patient) return null;

  return (
    <Modal
      title={`Notes about ${patient.name}`}
      note="Only you see these notes. Personal details are managed by the patient."
      icon="pen"
      onClose={closeModal}
    >
      <form onSubmit={submit} onChange={clearError} noValidate>
        <Field label="Status" group>
          <div className="picks is-row">
            {STATUSES.map((item) => (
              <Pick
                key={item}
                type="radio"
                name="status"
                title={item}
                checked={status === item}
                onChange={() => setStatus(item)}
              />
            ))}
          </div>
        </Field>
        <Field label="Conditions" optional hint="Separate them with commas.">
          <input
            value={conditions}
            placeholder="Hypertension, Asthma"
            onChange={(event) => setConditions(event.target.value)}
          />
        </Field>
        <FormError text={error} />
        <FormActions submit="Save changes" busy={busy} onCancel={closeModal} />
      </form>
    </Modal>
  );
}
