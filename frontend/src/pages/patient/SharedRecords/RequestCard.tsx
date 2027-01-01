import type { CSSProperties } from 'react';
import { Icon } from '../../../components/patient/icons/Icon';
import { useApp } from '../../../context/AppStore';
import type { RecordRequestView } from '../../../types/patient';
import { requestStatusOf } from '../../../utils/careStatus';
import { showDay, showMoment } from '../../../utils/dates';
import { doctorPhoto } from '../../../utils/doctorPhoto';

const TONE: Record<string, string> = { Pending: 'p-wa', Shared: 'p-ok' };

/** A doctor who asks for records. Nothing is shared until the patient chooses the records. */
export function RequestCard({ request, index }: { request: RecordRequestView; index: number }) {
  const { appointments, doctors, openModal } = useApp();
  const status = requestStatusOf(request, appointments);
  const visit = appointments.find((item) => item.id === request.appointmentId);
  return (
    <li className="card access" style={{ '--n': Math.min(index, 8) } as CSSProperties}>
      <header>
        <img src={doctorPhoto(doctors.find(({ id }) => id === request.doctorId))} alt="" />
        <div>
          <h2>{request.doctorName}</h2>
          <small>{[request.specialty, request.hospital].filter(Boolean).join(', ')}</small>
        </div>
        <span className={`pill ${TONE[status] ?? 'p-er'}`}>{status}</span>
      </header>
      <dl>
        <div>
          <dt>Asks for</dt>
          <dd>
            {request.categories.join(', ')}
            {request.detail && ` (${request.detail})`}
          </dd>
        </div>
        <div>
          <dt>Reason</dt>
          <dd>{request.reason}</dd>
        </div>
        {request.reply && (
          <div>
            <dt>Your message</dt>
            <dd>{request.reply}</dd>
          </div>
        )}
      </dl>
      <small>
        Received {showMoment(request.createdAt)}
        {visit && `, for your visit on ${showDay(visit.date)} at ${visit.time}`}
      </small>
      {status === 'Pending' && (
        <div className="access-actions">
          <button
            type="button"
            className="page-btn is-main"
            onClick={() => openModal({ kind: 'share', requestId: request.id })}
          >
            <Icon name="share" /> Choose records
          </button>
          <button
            type="button"
            className="page-btn danger"
            onClick={() => openModal({ kind: 'decline-request', id: request.id })}
          >
            Decline
          </button>
        </div>
      )}
    </li>
  );
}
