import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useApp } from '../../../context/AppStore';
import { ConfirmDialog } from '../../dialog/ConfirmDialog';
import { recordIcon } from '../../../utils/recordQuestions';
import { Icon } from '../icons/Icon';
import { Modal } from '../ui/Modal';
import { VerificationBadge } from '../ui/VerificationBadge';
import { PATIENT_ROUTES } from '../../../routes/paths';
import { useStoredFile } from '../../../hooks/useStoredFile';
import { showDay, showMoment } from '../../../utils/dates';
import { doctorPhoto } from '../../../utils/doctorPhoto';
import { useSession } from '../../../services/clinic/clinicStore';
import { AiSummary, SUMMARY_PRIVACY } from '../../common/AiSummary';
import { previewFile } from '../../../services/api';
import { downloadRecord, recordFilePath } from '../../../utils/downloadRecord';
import type { RecordStatus } from '../../../types/clinic';
import { EditRecordModal } from './EditRecordModal';
import { HistoryModal } from './HistoryModal';
import { DeclineRequestModal, ShareModal } from './ShareModals';
import { UploadModal } from './UploadModal';

const loadFile = (id: string) => previewFile(recordFilePath('patient', id));

/** What the state of a record means for its summary. */
const SUMMARY_STATE: Record<RecordStatus, string> = {
  Processed: 'Summary ready',
  Processing: 'Summary is being written',
  'Not Processed': 'No summary yet',
  Failed: 'Summary failed',
};
const SUMMARY_TONE: Record<RecordStatus, string> = {
  Processed: 'is-ok',
  Processing: 'is-wa',
  'Not Processed': '',
  Failed: 'is-er',
};

function RecordModal({ id }: { id: string }) {
  const { records, closeModal, notify, openModal, removeRecord, summarizeRecord } = useApp();
  const { hasAi } = useSession();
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
    <Modal
      title={record.title}
      note={record.provider}
      icon={recordIcon(record.category)}
      kind={record.category}
      size="wide"
      onClose={closeModal}
    >
      <ul className="m-tags">
        <li>{record.category}</li>
        <li>{showDay(record.recordDate)}</li>
        <li>{record.fileType}</li>
        <li className={SUMMARY_TONE[record.status]}>{SUMMARY_STATE[record.status]}</li>
      </ul>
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
      {hasAi &&
        record.uploaded &&
        (record.status === 'Not Processed' || record.status === 'Failed') && (
          <div className="summary-start">
            <button type="button" className="m-btn" disabled={starting} onClick={startSummary}>
              {record.status === 'Failed' ? 'Try the summary again' : 'Write a summary with AI'}
            </button>
            <small>{SUMMARY_PRIVACY}</small>
          </div>
        )}
      <p className="m-meta">Uploaded {showMoment(record.uploadedAt)}</p>
      <div className="m-actions d-wrap">
        <button type="button" className="m-btn is-red" onClick={requestDelete}>
          <Icon name="trash" />
          Delete
        </button>
        <button
          type="button"
          className="m-btn"
          onClick={() => openModal({ kind: 'edit-record', id: record.id })}
        >
          <Icon name="pen" />
          Edit
        </button>
        <button
          type="button"
          className="m-btn"
          onClick={() => openModal({ kind: 'share', recordId: record.id })}
        >
          <Icon name="share" />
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
          <Icon name="dl" />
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
    <Modal
      title={doctor.name}
      note={`${doctor.specialty}, ${doctor.hospital}`}
      icon="steth"
      onClose={closeModal}
    >
      <div className="m-doctor">
        <img src={doctorPhoto(doctor)} alt="" />
        <div>
          <VerificationBadge status={doctor.verification} />
          <p>{doctor.qualifications}</p>
          <small>PMDC number {doctor.licenseNumber}</small>
        </div>
      </div>
      <dl className="m-numbers">
        <div>
          <dt>Experience</dt>
          <dd>{doctor.experience} years</dd>
        </div>
        <div>
          <dt>Fee</dt>
          <dd>{doctor.fee === null ? 'Not listed' : `Rs. ${doctor.fee.toLocaleString()}`}</dd>
        </div>
        <div>
          <dt>Next free day</dt>
          <dd>{doctor.availability}</dd>
        </div>
      </dl>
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
      return <ConfirmDialog question={modal} onClose={closeModal} />;
  }
}
