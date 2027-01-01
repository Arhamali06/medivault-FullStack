import type { CSSProperties } from 'react';
import { Icon } from '../../../components/patient/icons/Icon';
import { useApp } from '../../../context/AppStore';
import type { AppointmentView } from '../../../types/patient';
import {
  isOpenRequest,
  isShareActive,
  isUpcoming,
  requestStatusOf,
  statusOf,
} from '../../../utils/careStatus';
import { fromDateKey, showDay, showMoment, untilDay } from '../../../utils/dates';
import { doctorPhoto } from '../../../utils/doctorPhoto';

const TONE: Record<string, string> = { Confirmed: 'p-ok', Completed: 'p-ok', Requested: 'p-wa' };

/** Points to the doctor's record request, or offers to share records before the visit. */
function SharePrompt({ appointment }: { appointment: AppointmentView }) {
  const { requests, shares, appointments, openModal } = useApp();
  const { doctorId, doctorName } = appointment;
  const request = requests.find(
    (item) => item.doctorId === doctorId && requestStatusOf(item, appointments) === 'Pending',
  );
  if (!request && shares.some((item) => item.doctorId === doctorId && isShareActive(item))) {
    return null;
  }
  return (
    <div className="ticket-prompt">
      <span>
        {request
          ? `${doctorName} asks you to share medical records.`
          : `${doctorName} cannot see any of your records. You can share some before the visit.`}
      </span>
      <button
        type="button"
        className="page-btn small"
        onClick={() =>
          request
            ? openModal({ kind: 'share', requestId: request.id })
            : openModal({ kind: 'share', doctorId })
        }
      >
        {request ? 'Answer' : 'Share records'}
      </button>
    </div>
  );
}

interface VisitCardProps {
  appointment: AppointmentView;
  index: number;
  open: boolean;
  onToggle: () => void;
}

/** An appointment as a ticket: the day on the stub, the rest beside it. */
export function VisitCard({ appointment, index, open, onToggle }: VisitCardProps) {
  const { doctors, cancelAppointment, openModal, notify } = useApp();
  const day = fromDateKey(appointment.date);
  const upcoming = isUpcoming(appointment);
  const request = isOpenRequest(appointment);
  const status = statusOf(appointment);
  const detailsId = `visit-${appointment.id}`;

  const askCancel = () =>
    openModal({
      kind: 'confirm',
      title: request ? 'Cancel this request?' : 'Cancel appointment?',
      message: `Cancel your appointment with ${appointment.doctorName} on ${showDay(appointment.date)} at ${appointment.time}?`,
      confirmLabel: request ? 'Cancel request' : 'Cancel appointment',
      cancelLabel: 'Keep it',
      danger: true,
      onConfirm: async () =>
        notify((await cancelAppointment(appointment.id)) ?? 'Appointment cancelled.'),
    });

  return (
    <li
      className={upcoming ? 'ticket is-upcoming' : 'ticket'}
      style={{ '--n': Math.min(index, 8) } as CSSProperties}
    >
      <time className="ticket-day" dateTime={appointment.date}>
        {day.toLocaleDateString('en-US', { weekday: 'short' })}
        <b>{day.getDate()}</b>
        {day.toLocaleDateString('en-US', { month: 'short', year: 'numeric' })}
      </time>
      <div className="ticket-main">
        <header>
          <img src={doctorPhoto(doctors.find(({ id }) => id === appointment.doctorId))} alt="" />
          <div>
            <h3>{appointment.doctorName}</h3>
            <p>{[appointment.specialty, appointment.hospital].filter(Boolean).join(', ')}</p>
            <p className="ticket-time">
              <Icon name="clock" /> {appointment.time}
              {(upcoming || request) && <span>{untilDay(appointment.date)}</span>}
            </p>
          </div>
          <span className={`pill ${TONE[status] ?? 'p-er'}`}>{status}</span>
        </header>
        {upcoming && <SharePrompt appointment={appointment} />}
        <div className="ticket-more" id={detailsId} data-open={open} inert={!open}>
          <dl>
            <div>
              <dt>Consultation fee</dt>
              <dd>
                {appointment.fee === null
                  ? 'Not provided'
                  : `Rs. ${appointment.fee.toLocaleString()}`}
              </dd>
            </div>
            <div>
              <dt>Reason</dt>
              <dd>{appointment.reason || 'Not provided'}</dd>
            </div>
            <div>
              <dt>Requested on</dt>
              <dd>{showMoment(appointment.createdAt)}</dd>
            </div>
          </dl>
        </div>
        <div className="ticket-actions">
          <button
            type="button"
            className="page-btn small"
            aria-expanded={open}
            aria-controls={detailsId}
            onClick={onToggle}
          >
            {open ? 'Hide details' : 'View details'}
          </button>
          {(upcoming || request) && (
            <button type="button" className="page-btn small danger" onClick={askCancel}>
              Cancel
            </button>
          )}
        </div>
      </div>
    </li>
  );
}
