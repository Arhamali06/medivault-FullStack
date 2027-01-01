import { useNavigate } from 'react-router-dom';
import { useDoctor } from '../../../context/DoctorStore';
import { useStoredFile } from '../../../hooks/useStoredFile';
import { DOCTOR_ROUTES } from '../../../routes/paths';
import { showMoment } from '../../../utils/dates';
import { recordIcon } from '../../../utils/recordQuestions';
import { formatDay } from '../../../utils/schedule';
import { AiSummary } from '../../common/AiSummary';
import { Icon } from '../../patient/icons/Icon';
import { Modal } from '../../patient/ui/Modal';

/** A record a patient shared. Closes its contents as soon as the permission ends. */
export function RecordModal({ id }: { id: string }) {
  const { records, patientById, loadFile, downloadRecord, closeModal } = useDoctor();
  const navigate = useNavigate();
  const record = records.find((item) => item.id === id);
  const patient = record && patientById(record.patientId);
  const { status: fileStatus, url } = useStoredFile(record, loadFile);

  if (!record || !patient) {
    return (
      <Modal
        title="Record not available"
        note="This record is not shared with you. Only the patient can give access to it."
        icon="lock"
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
  const mayDownload = record.permission === 'View and Download';

  return (
    <Modal
      title={record.title}
      note={`${patient.name} (${patient.pid})`}
      icon={recordIcon(record.category)}
      kind={record.category}
      size="wide"
      onClose={closeModal}
    >
      <ul className="m-tags">
        <li>{record.category}</li>
        <li>{formatDay(record.recordDate)}</li>
        <li>{record.fileType}</li>
        <li>{mayDownload ? 'You can view and download it' : 'You can only view it'}</li>
      </ul>
      {url && record.fileType === 'PDF' && (
        <iframe
          className="record-preview"
          title={`${record.title} preview`}
          src={mayDownload ? url : `${url}#toolbar=0`}
        />
      )}
      {url && record.fileType !== 'PDF' && (
        <img className="record-image-preview" src={url} alt={`Preview of ${record.title}`} />
      )}
      {record.uploaded && !url && (
        <p className="preview-unavailable">
          {fileStatus === 'loading' ? 'Loading preview...' : 'The file could not be loaded.'}
        </p>
      )}
      {record.description && (
        <p className="m-text">
          <b>Description:</b> {record.description}
        </p>
      )}
      <AiSummary record={record} />
      <p className="m-meta">Uploaded {showMoment(record.uploadedAt)}</p>
      <div className="m-actions d-wrap">
        <button
          type="button"
          className="m-btn"
          onClick={() => {
            closeModal();
            navigate(`${DOCTOR_ROUTES.assistant}?reports=${encodeURIComponent(record.id)}`);
          }}
        >
          <Icon name="spark" />
          Summarize with AI
        </button>
        <button
          type="button"
          className="m-btn primary"
          disabled={!mayDownload}
          title={mayDownload ? undefined : 'The patient allows viewing only'}
          onClick={() => void downloadRecord(record)}
        >
          <Icon name="dl" />
          Download
        </button>
      </div>
    </Modal>
  );
}
