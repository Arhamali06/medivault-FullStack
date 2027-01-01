import { useDoctor } from '../../../context/DoctorStore';
import { ConfirmDialog } from '../../dialog/ConfirmDialog';
import { Modal } from '../../patient/ui/Modal';
import { ActivityList } from '../ui/ActivityList';
import { CalendarModal } from './CalendarModal';
import { PatientFormModal } from './PatientFormModal';
import { RecordModal } from './RecordModals';
import { RequestRecordsModal } from './RequestRecordsModal';
import { BookModal, RescheduleModal, VisitModal } from './VisitModals';

export function DoctorModalHost() {
  const { modal, closeModal, activity } = useDoctor();
  if (!modal) return null;
  switch (modal.kind) {
    case 'visit':
      return <VisitModal id={modal.id} />;
    case 'book':
      return <BookModal patientId={modal.patientId} date={modal.date} />;
    case 'reschedule':
      return <RescheduleModal id={modal.id} />;
    case 'calendar':
      return <CalendarModal />;
    case 'patient-form':
      return <PatientFormModal id={modal.id} />;
    case 'record':
      return <RecordModal id={modal.id} />;
    case 'request-records':
      return <RequestRecordsModal patientId={modal.patientId} visitId={modal.visitId} />;
    case 'activity':
      return (
        <Modal title="Recent activity" icon="pulse" onClose={closeModal}>
          <ActivityList items={activity} />
        </Modal>
      );
    case 'confirm':
      return <ConfirmDialog question={modal} onClose={closeModal} />;
  }
}
