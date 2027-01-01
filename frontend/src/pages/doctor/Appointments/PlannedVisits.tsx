import type { CSSProperties, ReactNode } from 'react';
import { ActionMenu } from '../../../components/doctor/ui/ActionMenu';
import { PatientAvatar } from '../../../components/doctor/ui/Avatars';
import { Icon } from '../../../components/patient/icons/Icon';
import { useDoctor } from '../../../context/DoctorStore';
import { useVisitActions } from '../../../hooks/useVisitActions';
import type { Visit } from '../../../types/doctor';
import { fromDateKey, todayKey, untilDay } from '../../../utils/dates';
import { ageOf, byTime, isOpenRequest, isUpcomingVisit } from '../../../utils/schedule';

/** A visit as a ticket: the day on the stub, the patient beside it. */
function VisitTicket({
  visit,
  index,
  children,
}: {
  visit: Visit;
  index: number;
  children: ReactNode;
}) {
  const { patientById } = useDoctor();
  const { menuFor } = useVisitActions();
  const patient = patientById(visit.patientId);
  if (!patient) return null;
  const day = fromDateKey(visit.date);
  return (
    <li
      className={isUpcomingVisit(visit) ? 'ticket is-upcoming' : 'ticket'}
      style={{ '--n': Math.min(index, 8) } as CSSProperties}
    >
      <time className="ticket-day" dateTime={visit.date}>
        {day.toLocaleDateString('en-US', { weekday: 'short' })}
        <b>{day.getDate()}</b>
        {day.toLocaleDateString('en-US', { month: 'short', year: 'numeric' })}
      </time>
      <div className="ticket-main">
        <header>
          <PatientAvatar patient={patient} size={60} />
          <div>
            <h3>{patient.name}</h3>
            <p>
              {visit.type}, {ageOf(patient.dateOfBirth)} years, {patient.pid}
            </p>
            <p className="ticket-time">
              <Icon name="clock" /> {visit.time} <span>{untilDay(visit.date)}</span>
            </p>
          </div>
          <ActionMenu label={`More actions for ${patient.name}`} items={menuFor(visit)} />
        </header>
        {visit.reason && <p className="ticket-reason">{visit.reason}</p>}
        <div className="ticket-actions">{children}</div>
      </div>
    </li>
  );
}

/** Stops new bookings for today, until tomorrow. */
function TodaySwitch() {
  const { availability, saveAvailability, openModal, notify } = useDoctor();
  const away = availability.unavailableOn === todayKey();
  const change = async (unavailableOn: string, done: string) => {
    const problem = await saveAvailability({ ...availability, unavailableOn });
    notify(problem ?? done);
  };
  const askAway = () =>
    openModal({
      kind: 'confirm',
      title: 'Mark today as unavailable?',
      message:
        'No new appointments can be booked for today. Appointments that are already confirmed stay in your schedule. This ends automatically tomorrow.',
      confirmLabel: 'Mark as unavailable',
      onConfirm: () => change(todayKey(), 'Today is marked as unavailable.'),
    });
  return (
    <div className={away ? 'bookings-today is-away' : 'bookings-today'}>
      <span>
        <i aria-hidden="true" />
        {away
          ? 'Bookings are closed for today. They open again tomorrow.'
          : 'Patients can book the free times of today.'}
      </span>
      <button
        type="button"
        className="page-btn small"
        onClick={away ? () => change('', 'You are available again today.') : askAway}
      >
        {away ? 'Open bookings again' : 'Close bookings for today'}
      </button>
    </div>
  );
}

/** Requests to answer, beside the visits that are already agreed. */
export function PlannedVisits() {
  const { visits, openModal } = useDoctor();
  const { approve, reject } = useVisitActions();
  const requests = visits.filter(isOpenRequest).sort(byTime);
  const upcoming = visits.filter(isUpcomingVisit).sort(byTime);

  return (
    <>
      <TodaySwitch />
      <div className="planned">
        <section>
          <h2>
            Waiting for your answer <span>{requests.length}</span>
          </h2>
          {requests.length ? (
            <ul className="tickets">
              {requests.map((visit, index) => (
                <VisitTicket key={visit.id} visit={visit} index={index}>
                  <button
                    type="button"
                    className="page-btn small is-main"
                    onClick={() => approve(visit)}
                  >
                    <Icon name="check" /> Accept
                  </button>
                  <button
                    type="button"
                    className="page-btn small danger"
                    onClick={() => reject(visit)}
                  >
                    Reject
                  </button>
                </VisitTicket>
              ))}
            </ul>
          ) : (
            <p className="page-empty">You have answered every request. New ones appear here.</p>
          )}
        </section>
        <section>
          <h2>
            Coming up <span>{upcoming.length}</span>
          </h2>
          {upcoming.length ? (
            <ul className="tickets">
              {upcoming.map((visit, index) => (
                <VisitTicket key={visit.id} visit={visit} index={index}>
                  <button
                    type="button"
                    className="page-btn small"
                    onClick={() => openModal({ kind: 'visit', id: visit.id })}
                  >
                    View details
                  </button>
                </VisitTicket>
              ))}
            </ul>
          ) : (
            <p className="page-empty">No visits ahead.</p>
          )}
        </section>
      </div>
    </>
  );
}
