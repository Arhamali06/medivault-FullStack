import { useAdmin } from '../../../context/AdminStore';
import { showMoment } from '../../../utils/dates';
import { formatDay } from '../../../utils/schedule';
import { ConfirmDialog } from '../../dialog/ConfirmDialog';
import { Modal } from '../../patient/ui/Modal';
import { Facts, VisitTag } from '../ui/Bits';
import { ChangesModal, DocumentModal, RejectModal, ReviewModal } from './ReviewModals';
import { EditUserModal, UserActivityModal, UserModal } from './UserModals';

export function AdminModalHost() {
  const { modal, closeModal } = useAdmin();
  if (!modal) return null;
  switch (modal.kind) {
    case 'user':
      return <UserModal id={modal.id} />;
    case 'edit-user':
      return <EditUserModal id={modal.id} />;
    case 'user-activity':
      return <UserActivityModal id={modal.id} />;
    case 'review':
      return <ReviewModal id={modal.id} />;
    case 'reject':
      return <RejectModal id={modal.id} />;
    case 'changes':
      return <ChangesModal id={modal.id} />;
    case 'document':
      return <DocumentModal id={modal.id} index={modal.index} />;
    case 'visit':
      return <VisitModal id={modal.id} />;
    case 'confirm':
      return <ConfirmDialog question={modal} onClose={closeModal} />;
  }
}

/** Only what is needed to monitor bookings: the reason is between the patient and the doctor. */
function VisitModal({ id }: { id: string }) {
  const { visits, userById, openModal, closeModal } = useAdmin();
  const visit = visits.find((item) => item.id === id);
  if (!visit) return null;
  const patient = userById(visit.patientId);
  const doctor = userById(visit.doctorId);
  return (
    <Modal
      title={`Appointment ${visit.code}`}
      note={`${formatDay(visit.date)} at ${visit.time}, 30 minutes`}
      icon="cal"
      onClose={closeModal}
    >
      <VisitTag status={visit.status} />
      <Facts
        facts={[
          ['Patient', visit.patientName],
          ['Contact', patient && [patient.email, patient.phone].filter(Boolean).join(', ')],
          ['Doctor', visit.doctorName],
          ['Specialization', visit.specialty],
          ['Hospital', doctor?.role === 'Doctor' && doctor.hospital],
          ['Booked on', showMoment(visit.bookedAt)],
          ['Accepted on', visit.acceptedAt ? showMoment(visit.acceptedAt) : 'Not accepted'],
        ]}
      />
      <p className="d-note a-gap">
        The reason and notes of an appointment are only visible to the patient and the doctor.
      </p>
      <div className="m-actions d-wrap">
        <button
          type="button"
          className="m-btn"
          onClick={() => openModal({ kind: 'user', id: visit.patientId })}
        >
          View patient
        </button>
        <button
          type="button"
          className="m-btn"
          onClick={() => openModal({ kind: 'user', id: visit.doctorId })}
        >
          View doctor
        </button>
        <button type="button" className="m-btn primary" onClick={closeModal}>
          Close
        </button>
      </div>
    </Modal>
  );
}
