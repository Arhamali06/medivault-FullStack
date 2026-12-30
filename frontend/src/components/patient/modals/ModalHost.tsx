import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useApp } from '../../../context/AppStore';
import { Modal } from '../ui/Modal';
import { VerificationBadge } from '../ui/VerificationBadge';
import { ProfileForm } from '../profile/ProfileForm';
import { PATIENT_ROUTES } from '../../../routes/paths';
import { useStoredFile } from '../../../hooks/useStoredFile';
import { showDay, showMoment } from '../../../utils/dates';
import { doctorPhoto } from '../../../utils/doctorPhoto';
import { useSession } from '../../../services/clinic/clinicStore';
import { AiSummary, SUMMARY_PRIVACY } from '../../common/AiSummary';
import { previewFile } from '../../../services/api';
import { downloadRecord, recordFilePath } from '../../../utils/downloadRecord';
import { EditRecordModal } from './EditRecordModal';
import { HistoryModal } from './HistoryModal';
import { DeclineRequestModal, ShareModal } from './ShareModals';
import { UploadModal } from './UploadModal';

function EditProfileModal() {
  const { closeModal } = useApp();
  return (
    <Modal title="Edit personal information" onClose={closeModal}>
      <p className="m-text">Update the profile details used across your MediVault dashboard.</p>
      <ProfileForm autoFocus onDone={closeModal} onCancel={closeModal} />
    </Modal>
  );
}

const loadFile = (id: string) => previewFile(recordFilePath('patient', id));

function RecordModal({ id }: { id: string }) {
  const { records, closeModal, notify, openModal, removeRecord, summarizeRecord } = useApp();
  const { canSummarize } = useSession();
  const [starting, setStarting] = useState(false);
  const record = records.find((item) => item.id === id);
  const { status: fileStatus, url: previewUrl } = useStoredFile(record, loadFile);
  if (!record) return null;

  const startSummary = async () => {
    setStarting(true);
    const problem = await summarizeRecord(record.id);
    setStarting(false);
    if (problem) notify(problem);
  };
  const requestDelete = () =>
    openModal({
      kind: 'confirm',
      title: 'Delete this medical record?',
      message: `"${record.title}" will be deleted and removed from any active shares.`,
      confirmLabel: 'Delete record',
      danger: true,
      onConfirm: async () => {
        notify((await removeRecord(record.id)) ?? 'Record deleted.');
      },
    });

  return (
    <Modal title={record.title} onClose={closeModal}>
      <p className="m-meta">
        {record.provider} • {record.fileType} • {record.category}
      </p>
      <p className="m-meta">
        Record date: {showDay(record.recordDate)} • Uploaded: {showMoment(record.uploadedAt)}
      </p>
      <span
        className={`pill ${record.status === 'Processed' ? 'p-ok' : record.status === 'Failed' ? 'p-er' : 'p-wa'}`}
      >
        {record.status}
      </span>
      {previewUrl && record.fileType === 'PDF' ? (
        <iframe className="record-preview" title={`${record.title} preview`} src={previewUrl} />
      ) : previewUrl && (record.fileType === 'JPG' || record.fileType === 'PNG') ? (
        <img className="record-image-preview" src={previewUrl} alt={`Preview of ${record.title}`} />
      ) : (
        <p className="preview-unavailable">
          {fileStatus === 'loading'
            ? 'Loading preview...'
            : fileStatus === 'missing'
              ? 'The file could not be loaded. Close this window and try again.'
              : 'No preview is available. You can download the record.'}
        </p>
      )}
      {record.description && (
        <p className="m-text">
          <b>Description:</b> {record.description}
        </p>
      )}
      <AiSummary record={record} />
      {canSummarize &&
        record.uploaded &&
        (record.status === 'Not Processed' || record.status === 'Failed') && (
          <div className="summary-start">
            <button type="button" className="m-btn" disabled={starting} onClick={startSummary}>
              {record.status === 'Failed' ? 'Try the summary again' : 'Write a summary with AI'}
            </button>
            <small>{SUMMARY_PRIVACY}</small>
          </div>
        )}
      <div className="m-actions">
        <button type="button" className="m-btn danger" onClick={requestDelete}>
          Delete
        </button>
        <button
          type="button"
          className="m-btn"
          onClick={() => openModal({ kind: 'edit-record', id: record.id })}
        >
          Edit
        </button>
        <button
          type="button"
          className="m-btn"
          onClick={() => openModal({ kind: 'share', recordId: record.id })}
        >
          Share
        </button>
        <button
          type="button"
          className="m-btn primary"
          disabled={fileStatus === 'loading' || fileStatus === 'missing'}
          onClick={async () => {
            const problem = await downloadRecord('patient', record);
            if (problem) notify(problem);
          }}
        >
          Download
        </button>
      </div>
    </Modal>
  );
}

function DoctorModal({ id }: { id: string }) {
  const { doctors, closeModal } = useApp();
  const navigate = useNavigate();
  const doctor = doctors.find((item) => item.id === id);
  if (!doctor) return null;

  return (
    <Modal title={`${doctor.name} profile`} onClose={closeModal}>
      <div className="doctor-modal-profile">
        <img src={doctorPhoto(doctor)} alt="" />
        <div>
          <h3>{doctor.name}</h3>
          <p>
            {doctor.specialty} · {doctor.hospital}
          </p>
          <p>
            {doctor.qualifications} · {doctor.experience} years of experience
          </p>
          <p>
            Consultation fee:{' '}
            {doctor.fee === null ? 'not provided' : `Rs. ${doctor.fee.toLocaleString()}`}
          </p>
          <p>
            License: {doctor.licenseNumber} · Next free day: {doctor.availability}
          </p>
          <VerificationBadge status={doctor.verification} />
        </div>
      </div>
      {doctor.about && <p className="m-text">{doctor.about}</p>}
      {!doctor.listed && <p className="m-text">This doctor cannot be booked at the moment.</p>}
      <div className="m-actions">
        <button type="button" className="m-btn" onClick={closeModal}>
          Close
        </button>
        <button
          type="button"
          className="m-btn primary"
          disabled={!doctor.listed}
          onClick={() => {
            closeModal();
            navigate(
              `${PATIENT_ROUTES.appointments}?doctor=${encodeURIComponent(doctor.id)}&booking=1`,
            );
          }}
        >
          Book appointment
        </button>
      </div>
    </Modal>
  );
}

export function ModalHost() {
  const { modal, closeModal } = useApp();
  if (!modal) return null;
  switch (modal.kind) {
    case 'upload':
      return <UploadModal initialFiles={modal.files} answering={modal.answering} />;
    case 'edit-profile':
      return <EditProfileModal />;
    case 'record':
      return <RecordModal id={modal.id} />;
    case 'edit-record':
      return <EditRecordModal id={modal.id} />;
    case 'share':
      return <ShareModal {...modal} />;
    case 'decline-request':
      return <DeclineRequestModal id={modal.id} />;
    case 'doctor':
      return <DoctorModal id={modal.id} />;
    case 'history':
      return <HistoryModal kind={modal.entry} id={modal.id} />;
    case 'confirm':
      return (
        <Modal title={modal.title} onClose={closeModal}>
          <p className="m-text">{modal.message}</p>
          <div className="m-actions">
            <button type="button" className="m-btn" onClick={closeModal}>
              {modal.cancelLabel ?? 'Cancel'}
            </button>
            <button
              type="button"
              className={modal.danger ? 'm-btn danger' : 'm-btn primary'}
              onClick={() => {
                closeModal();
                modal.onConfirm();
              }}
            >
              {modal.confirmLabel}
            </button>
          </div>
        </Modal>
      );
  }
}
