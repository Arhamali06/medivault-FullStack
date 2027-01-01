import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useApp } from '../../../context/AppStore';
import { useSend } from '../../../hooks/useSend';
import { PATIENT_ROUTES } from '../../../routes/paths';
import {
  HISTORY_CATEGORY,
  MAX_REQUEST_TEXT,
  REQUEST_CLOSED,
} from '../../../services/clinic/requests';
import { MEDICAL_HISTORY, requestStatusOf } from '../../../utils/careStatus';
import { recordIcon } from '../../../utils/recordQuestions';
import { dateKeyFromToday, showDay } from '../../../utils/dates';
import { Field, FormActions, FormError, Pick } from '../../dialog/Form';
import { Chips } from '../ui/Chips';
import { Icon } from '../icons/Icon';
import { Dropdown } from '../ui/Dropdown';
import { Modal } from '../ui/Modal';

const PERIODS = [
  { days: 7, label: '1 week' },
  { days: 30, label: '30 days' },
  { days: 90, label: '90 days' },
];

interface ShareModalProps {
  recordId?: string;
  /** Preselects a doctor. */
  doctorId?: string;
  /** Answers this record request: the doctor is fixed and matching records come first. */
  requestId?: string;
  /** Records that were already ticked before the patient went to upload a missing one. */
  selected?: string[];
}

export function ShareModal({ recordId, doctorId: chosenId, requestId, selected }: ShareModalProps) {
  const {
    records,
    history,
    myDoctors,
    requests,
    appointments,
    addShare,
    openModal,
    closeModal,
    notify,
  } = useApp();
  const navigate = useNavigate();
  const request = requests.find((item) => item.id === requestId);
  const [doctorId, setDoctorId] = useState(request?.doctorId ?? chosenId ?? myDoctors[0]?.id ?? '');
  const [selectedIds, setSelectedIds] = useState<string[]>(
    selected ?? (recordId ? [recordId] : []),
  );
  const toggle = (id: string, checked: boolean) => {
    setSelectedIds((current) =>
      checked ? [...current, id] : current.filter((item) => item !== id),
    );
  };
  const [permission, setPermission] = useState<'View Only' | 'View and Download'>('View Only');
  const [expiresAt, setExpiresAt] = useState(() => dateKeyFromToday(30));
  const { error, busy, submit, clearError } = useSend(async () => {
    const result = await addShare(doctorId, selectedIds, permission, expiresAt, requestId);
    if (result.error) return result.error;
    notify(
      result.updated
        ? 'This was already shared with this doctor. The sharing settings were updated.'
        : 'Record access shared.',
    );
    closeModal();
    return null;
  });

  if (requestId && (!request || requestStatusOf(request, appointments) !== 'Pending')) {
    return (
      <Modal
        title="Share medical records"
        note={`${REQUEST_CLOSED} Nothing was shared.`}
        icon="share"
        size="small"
        ask="plain"
        onClose={closeModal}
      >
        <div className="m-actions">
          <button type="button" className="m-btn" onClick={closeModal}>
            Close
          </button>
        </div>
      </Modal>
    );
  }
  if (!myDoctors.length) {
    return (
      <Modal
        title="Share medical records"
        note="You can share records with a doctor after they have accepted an appointment with you."
        icon="share"
        size="small"
        ask="plain"
        onClose={closeModal}
      >
        <div className="m-actions">
          <button type="button" className="m-btn" onClick={closeModal}>
            Close
          </button>
          <button
            type="button"
            className="m-btn primary"
            onClick={() => {
              closeModal();
              navigate(`${PATIENT_ROUTES.appointments}?booking=1`);
            }}
          >
            Request an appointment
          </button>
        </div>
      </Modal>
    );
  }

  const asked = (category: string) => request?.categories.includes(category) ?? false;
  const listed = [...records].sort((a, b) => Number(asked(b.category)) - Number(asked(a.category)));

  return (
    <Modal
      title="Share medical records"
      note="The doctor sees only what you select, and you can end access at any time."
      icon="share"
      size="wide"
      onClose={closeModal}
    >
      <form onSubmit={submit} onChange={clearError} noValidate>
        {request ? (
          <div className="request-summary">
            <b>{request.doctorName} asks for:</b> {request.categories.join(', ')}
            {request.detail && ` (${request.detail})`}
            <br />
            <b>Reason:</b> {request.reason}
          </div>
        ) : (
          <Field label="Doctor" hint="Doctors who accepted an appointment with you." group>
            <Dropdown
              className="dropdown-modal"
              ariaLabel="Choose doctor"
              value={doctorId}
              options={myDoctors.map((doctor) => ({
                label: `${doctor.name} · ${doctor.specialty}`,
                value: doctor.id,
              }))}
              onChange={(value) => {
                setDoctorId(value);
                clearError();
              }}
            />
          </Field>
        )}
        <Field label="What to share" group>
          <div className="picks is-long">
            <Pick
              icon="heart"
              title="My medical history"
              text={`${
                history.length
                  ? 'Diagnoses, allergies and medications, with later changes'
                  : 'Nothing added yet'
              }${asked(HISTORY_CATEGORY) ? ' • Asked for' : ''}`}
              disabled={!history.length}
              checked={selectedIds.includes(MEDICAL_HISTORY)}
              onChange={(checked) => toggle(MEDICAL_HISTORY, checked)}
            />
            {listed.map((record) => (
              <Pick
                key={record.id}
                icon={recordIcon(record.category)}
                kind={record.category}
                title={record.title}
                text={`${showDay(record.recordDate)}${asked(record.category) ? ' • Asked for' : ''}`}
                checked={selectedIds.includes(record.id)}
                onChange={(checked) => toggle(record.id, checked)}
              />
            ))}
          </div>
          {!listed.length && <p className="m-meta">You have no records to share yet.</p>}
          {request && (
            <button
              type="button"
              className="m-btn small"
              onClick={() =>
                openModal({
                  kind: 'upload',
                  answering: { requestId: request.id, selected: selectedIds },
                })
              }
            >
              <Icon name="up" />
              Upload a missing record
            </button>
          )}
        </Field>
        <Field label="The doctor can" group>
          <div className="picks">
            <Pick
              type="radio"
              name="permission"
              icon="eye"
              title="Only view"
              text="Read it in MediVault"
              checked={permission === 'View Only'}
              onChange={() => setPermission('View Only')}
            />
            <Pick
              type="radio"
              name="permission"
              icon="dl"
              title="View and download"
              text="Also keep a copy"
              checked={permission === 'View and Download'}
              onChange={() => setPermission('View and Download')}
            />
          </div>
        </Field>
        <Field label="Access ends" group>
          <div className="m-until">
            <Chips
              label="Length of access"
              value={expiresAt}
              options={PERIODS.map(({ days, label }) => ({ value: dateKeyFromToday(days), label }))}
              onChange={(value) => {
                setExpiresAt(value);
                clearError();
              }}
            />
            <input
              type="date"
              aria-label="Last day of access"
              min={dateKeyFromToday(1)}
              value={expiresAt}
              onChange={(event) => setExpiresAt(event.target.value)}
            />
          </div>
        </Field>
        <FormError text={error} />
        <FormActions
          submit="Share"
          busy={busy}
          disabled={!records.length && !history.length}
          onCancel={closeModal}
        >
          <p className="m-sum" aria-live="polite">
            {selectedIds.length > 0 && `${selectedIds.length} selected`}
          </p>
        </FormActions>
      </form>
    </Modal>
  );
}

export function DeclineRequestModal({ id }: { id: string }) {
  const { requests, declineRequest, closeModal, notify } = useApp();
  const [message, setMessage] = useState('');
  const { busy, submit } = useSend(async () => {
    notify((await declineRequest(id, message)) ?? 'Request declined.');
    closeModal();
    return null;
  });
  const request = requests.find((item) => item.id === id);
  if (!request) return null;
  return (
    <Modal
      title="Decline this request?"
      note={`${request.doctorName} will be told that you declined. Your appointment does not change.`}
      icon="ban"
      kind="Blood Tests"
      onClose={closeModal}
    >
      <form onSubmit={submit} noValidate>
        <Field label="Message to the doctor" optional count={[message.length, MAX_REQUEST_TEXT]}>
          <textarea
            rows={3}
            maxLength={MAX_REQUEST_TEXT}
            placeholder="For example: I do not have this report"
            value={message}
            onChange={(event) => setMessage(event.target.value)}
          />
        </Field>
        <FormActions
          submit="Decline request"
          danger
          busy={busy}
          cancel="Keep request"
          onCancel={closeModal}
        />
      </form>
    </Modal>
  );
}
