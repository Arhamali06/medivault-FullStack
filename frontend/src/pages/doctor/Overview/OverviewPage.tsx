import { useState, type CSSProperties } from 'react';
import { Link } from 'react-router-dom';
import { ActionMenu } from '../../../components/doctor/ui/ActionMenu';
import { ActivityList } from '../../../components/doctor/ui/ActivityList';
import { PatientAvatar } from '../../../components/doctor/ui/Avatars';
import { VisitStatusTag } from '../../../components/doctor/ui/Bits';
import { Icon } from '../../../components/patient/icons/Icon';
import { useDoctor } from '../../../context/DoctorStore';
import { useVisitActions } from '../../../hooks/useVisitActions';
import { DOCTOR_ROUTES } from '../../../routes/paths';
import type { Visit } from '../../../types/doctor';
import { dateKeyFromToday, fromDateKey, todayKey, untilDay } from '../../../utils/dates';
import { greeting } from '../../../utils/greeting';
import {
  ageOf,
  byTime,
  formatDay,
  isOpenRequest,
  isUpcomingVisit,
  statusOf,
} from '../../../utils/schedule';
import { DayLine } from './DayLine';
import { Practice } from './Practice';
import '../../../styles/home.css';
import './overview.css';

const DAYS = [-1, 0, 1, 2, 3, 4, 5, 6];
const SHOWN = 4;
const NEAR: Record<string, string> = { '-1': 'Yesterday', 0: 'Today', 1: 'Tomorrow' };

const isBooked = (visit: Visit) => ['Confirmed', 'Completed', 'No-show'].includes(statusOf(visit));
const count = (number: number, noun: string) => `${number} ${noun}${number === 1 ? '' : 's'}`;
const dayTitle = (offset: number) => {
  const date = fromDateKey(dateKeyFromToday(offset));
  const long = date.toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric' });
  return NEAR[offset] ? `${NEAR[offset]}, ${long}` : long;
};

export default function OverviewPage() {
  const { profile, visits, activity, patientById, openModal } = useDoctor();
  const { approve, reject, menuFor } = useVisitActions();
  const [offset, setOffset] = useState(0);

  const booked = visits.filter(isBooked);
  const bookedOn = (key: string) => booked.filter((visit) => visit.date === key);
  const day = dateKeyFromToday(offset);
  const schedule = bookedOn(day).sort(byTime);
  const today = bookedOn(todayKey()).length;
  const change = today - bookedOn(dateKeyFromToday(-1)).length;
  const week = DAYS.slice(1).reduce(
    (sum, item) => sum + bookedOn(dateKeyFromToday(item)).length,
    0,
  );

  const next = visits.filter(isUpcomingVisit).sort(byTime)[0];
  const patient = next && patientById(next.patientId);
  const requests = visits.filter(isOpenRequest).sort(byTime);

  return (
    <>
      <section className="card home">
        <div className="home-top">
          <div className="home-hello">
            <h2>
              {greeting()}, {profile.displayName || profile.name}
            </h2>
            <p>
              You have {today ? count(today, 'visit') : 'no visits'} today
              {change !== 0 &&
                `, ${Math.abs(change)} ${change > 0 ? 'more' : 'fewer'} than yesterday`}
              , and {week} in the next seven days.{' '}
              {requests.length > 0 && (
                <Link to={DOCTOR_ROUTES.appointments}>
                  {count(requests.length, 'request')} {requests.length === 1 ? 'waits' : 'wait'} for
                  your answer.
                </Link>
              )}
            </p>
          </div>
          <div className="days" role="group" aria-label="Day shown below">
            {DAYS.map((item) => {
              const key = dateKeyFromToday(item);
              const date = fromDateKey(key);
              const number = bookedOn(key).length;
              return (
                <button
                  key={item}
                  type="button"
                  aria-pressed={item === offset}
                  aria-label={`${dayTitle(item)}, ${count(number, 'visit')}`}
                  onClick={() => setOffset(item)}
                >
                  <small>
                    {item ? date.toLocaleDateString('en-US', { weekday: 'short' }) : 'Today'}
                  </small>
                  <b>{date.getDate()}</b>
                  <span aria-hidden="true">
                    {Array.from({ length: Math.min(number, 5) }, (_, index) => (
                      <i key={index} />
                    ))}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        <DayLine day={day} visits={schedule} />

        <div className="agenda-head">
          <h3>{dayTitle(offset)}</h3>
          <Link className="page-link" to={`${DOCTOR_ROUTES.appointments}?view=all`}>
            All appointments <Icon name="arr" />
          </Link>
        </div>
        {schedule.length ? (
          <ul className="agenda" key={day}>
            {schedule.map((visit, index) => {
              const person = patientById(visit.patientId);
              return (
                person && (
                  <li key={visit.id} style={{ '--n': Math.min(index, 8) } as CSSProperties}>
                    <time>{visit.time}</time>
                    <PatientAvatar patient={person} size={42} />
                    <span>
                      <b>{person.name}</b>
                      <small>{visit.type}</small>
                    </span>
                    <VisitStatusTag visit={visit} />
                    <ActionMenu label={`Actions for ${person.name}`} items={menuFor(visit)} />
                  </li>
                )
              );
            })}
          </ul>
        ) : (
          <p className="agenda-free" key={day}>
            No visits on this day.
          </p>
        )}
      </section>

      <div className="home-grid">
        {next && patient ? (
          <section className="visit">
            <p className="visit-label">Your next patient</p>
            <p className="visit-when">
              {untilDay(next.date)}, {next.time}
            </p>
            <div className="visit-who">
              <PatientAvatar patient={patient} size={50} />
              <span>
                <b>{patient.name}</b>
                <small>
                  {next.type}, {ageOf(patient.dateOfBirth)} years
                </small>
              </span>
            </div>
            {next.reason && <p className="visit-text visit-reason">{next.reason}</p>}
            <div className="visit-actions">
              <button type="button" onClick={() => openModal({ kind: 'visit', id: next.id })}>
                View details
              </button>
              <Link to={`${DOCTOR_ROUTES.records}?patient=${patient.id}`}>Records</Link>
            </div>
          </section>
        ) : (
          <section className="visit">
            <p className="visit-label">Your next patient</p>
            <p className="visit-when">No visits ahead</p>
            <p className="visit-text">
              {requests.length
                ? 'Accept a request, and the visit shows up here.'
                : 'New requests from patients show up here.'}
            </p>
            <div className="visit-actions">
              <Link to={DOCTOR_ROUTES.appointments}>Open appointments</Link>
            </div>
          </section>
        )}

        <section className="card panel">
          <div className="panel-head">
            <h2>Waiting for your answer</h2>
          </div>
          {requests.length ? (
            <ul className="rows">
              {requests.slice(0, SHOWN).map((visit) => {
                const person = patientById(visit.patientId);
                return (
                  person && (
                    <li key={visit.id}>
                      <button
                        type="button"
                        className="rows-main"
                        onClick={() => openModal({ kind: 'visit', id: visit.id })}
                      >
                        <PatientAvatar patient={person} size={42} />
                        <span>
                          <b>{person.name}</b>
                          <small>
                            {formatDay(visit.date).replace(/, \d+$/, '')}, {visit.time}
                          </small>
                        </span>
                      </button>
                      <button
                        type="button"
                        className="round is-yes"
                        aria-label={`Accept ${person.name}`}
                        onClick={() => approve(visit)}
                      >
                        <Icon name="check" />
                      </button>
                      <button
                        type="button"
                        className="round is-no"
                        aria-label={`Reject ${person.name}`}
                        onClick={() => reject(visit)}
                      >
                        <Icon name="close" />
                      </button>
                    </li>
                  )
                );
              })}
            </ul>
          ) : (
            <p className="panel-empty">You have answered every request.</p>
          )}
          {requests.length > SHOWN && (
            <Link className="page-link" to={DOCTOR_ROUTES.appointments}>
              All {requests.length} requests <Icon name="arr" />
            </Link>
          )}
        </section>

        <section className="card panel">
          <div className="panel-head">
            <h2>Latest activity</h2>
            {activity.length > SHOWN && (
              <button
                type="button"
                className="page-link"
                onClick={() => openModal({ kind: 'activity' })}
              >
                View all <Icon name="arr" />
              </button>
            )}
          </div>
          <ActivityList items={activity.slice(0, SHOWN)} />
        </section>
      </div>

      <Practice booked={booked} />
    </>
  );
}
