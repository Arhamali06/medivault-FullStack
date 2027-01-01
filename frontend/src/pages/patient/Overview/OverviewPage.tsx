import { useMemo, type CSSProperties } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { CountUp } from '../../../components/patient/ui/CountUp';
import { Icon } from '../../../components/patient/icons/Icon';
import type { IconName } from '../../../components/patient/icons/iconNames';
import { useApp } from '../../../context/AppStore';
import { PATIENT_ROUTES } from '../../../routes/paths';
import { useSession } from '../../../services/clinic/clinicStore';
import type { HistoryKind } from '../../../types/clinic';
import {
  bySoonest,
  isOpenRequest,
  isPastAppointment,
  isShareActive,
  isUpcoming,
  requestStatusOf,
} from '../../../utils/careStatus';
import { showDay, untilDay } from '../../../utils/dates';
import { doctorPhoto } from '../../../utils/doctorPhoto';
import { greeting } from '../../../utils/greeting';
import { listOf, profileCompletion } from '../../../utils/profileCompletion';
import { recordIcon, suggestedQuestions } from '../../../utils/recordQuestions';
import { AskBox } from './AskBox';
import { HealthLine, type LineEvent } from './HealthLine';
import { RecentRecords } from './RecentRecords';
import '../../../styles/home.css';

const HEALTH: { kind: HistoryKind; label: string; icon: IconName }[] = [
  { kind: 'allergy', label: 'Allergies', icon: 'warn' },
  { kind: 'diagnosis', label: 'Diagnoses', icon: 'steth' },
  { kind: 'current-medication', label: 'Medicines', icon: 'pill' },
];

interface Task {
  id: string;
  icon: IconName;
  title: string;
  text: string;
  to: string;
}

const visitLink = (id: string) =>
  `${PATIENT_ROUTES.appointments}?appointment=${encodeURIComponent(id)}`;
const BOOKING = `${PATIENT_ROUTES.appointments}?booking=1`;

export default function OverviewPage() {
  const { records, appointments, shares, requests, profile, doctors, history, openModal } =
    useApp();
  const { hasAi } = useSession();
  const navigate = useNavigate();

  const planned = appointments
    .filter((item) => isUpcoming(item) || isOpenRequest(item))
    .sort(bySoonest);
  const past = appointments.filter(isPastAppointment).sort(bySoonest);
  const last = past[past.length - 1];
  const next = planned[0];
  const nextDoctor = doctors.find(({ id }) => id === next?.doctorId);
  const readers = new Set(shares.filter(isShareActive).map(({ doctorId }) => doctorId)).size;

  const questions = useMemo(() => {
    const newest = records
      .filter(({ status }) => status === 'Processed')
      .sort((a, b) => b.recordDate.localeCompare(a.recordDate));
    return newest.length || history.length ? suggestedQuestions(newest).slice(0, 2) : [];
  }, [records, history]);

  const events: LineEvent[] = [
    ...records.map((record) => ({
      id: record.id,
      date: record.recordDate,
      title: record.title,
      icon: recordIcon(record.category),
      kind: record.category,
      open: () => openModal({ kind: 'record', id: record.id }),
    })),
    ...[...past, ...planned].map((visit) => ({
      id: visit.id,
      date: visit.date,
      title: `Visit to ${visit.doctorName}`,
      icon: 'steth' as const,
      kind: 'Visit',
      open: () => navigate(visitLink(visit.id)),
    })),
  ];

  const { percent, missing } = profileCompletion(profile);
  const waiting = requests.filter((item) => requestStatusOf(item, appointments) === 'Pending');
  const unread = records.filter(({ status }) => status === 'Not Processed' || status === 'Failed');
  const tasks: Task[] = [
    ...(waiting.length
      ? [
          {
            id: 'requests',
            icon: 'share' as const,
            title: waiting.length === 1 ? 'Answer a doctor' : `Answer ${waiting.length} requests`,
            text:
              waiting.length === 1
                ? `${doctors.find(({ id }) => id === waiting[0].doctorId)?.name ?? 'A doctor'} asks to see your records`
                : 'Doctors ask to see your records',
            to: `${PATIENT_ROUTES.shared}?tab=requests`,
          },
        ]
      : []),
    ...(missing.length
      ? [
          {
            id: 'profile',
            icon: 'user' as const,
            title: `Complete your profile (${percent}%)`,
            text: `Add your ${listOf(missing)}`,
            to: PATIENT_ROUTES.settings,
          },
        ]
      : []),
    ...(hasAi && unread.length
      ? [
          {
            id: 'summaries',
            icon: 'spark' as const,
            title: 'Get AI summaries',
            text: `${unread.length} ${unread.length === 1 ? 'record has' : 'records have'} none yet`,
            to: PATIENT_ROUTES.records,
          },
        ]
      : []),
    ...(history.length
      ? []
      : [
          {
            id: 'history',
            icon: 'shield' as const,
            title: 'Add your medical history',
            text: 'Allergies, diagnoses and medicines',
            to: PATIENT_ROUTES.history,
          },
        ]),
  ];

  return (
    <>
      <section className="card home">
        <div className="home-top">
          <div className="home-hello">
            <h2>
              {greeting()}, {profile.displayName || profile.fullName}
            </h2>
            <p>
              You have{' '}
              <Link to={PATIENT_ROUTES.records}>
                <CountUp value={records.length} /> {records.length === 1 ? 'record' : 'records'}
              </Link>
              ,{' '}
              <Link to={PATIENT_ROUTES.appointments}>
                {planned.length ? <CountUp value={planned.length} /> : 'no'}{' '}
                {planned.length === 1 ? 'visit' : 'visits'} planned
              </Link>{' '}
              and{' '}
              <Link to={PATIENT_ROUTES.shared}>
                {readers ? <CountUp value={readers} /> : 'no'}{' '}
                {readers === 1 ? 'doctor' : 'doctors'}
              </Link>{' '}
              who can see your records.
            </p>
            <div className="home-actions">
              <button
                type="button"
                className="page-btn is-main"
                onClick={() => openModal({ kind: 'upload' })}
              >
                <Icon name="up" /> Add a record
              </button>
              <button type="button" className="page-btn" onClick={() => navigate(BOOKING)}>
                <Icon name="cal" /> Book a visit
              </button>
            </div>
          </div>
          {hasAi && <AskBox questions={questions} />}
        </div>
        <HealthLine events={events} />
      </section>

      <section className="home-grid">
        <div className={`visit${next ? '' : ' is-free'}`}>
          {next ? (
            <>
              <p className="visit-label">
                {isUpcoming(next) ? 'Your next visit' : 'Waiting for the doctor to accept'}
              </p>
              <p className="visit-when">{untilDay(next.date)}</p>
              <div className="visit-who">
                <img src={doctorPhoto(nextDoctor)} alt="" />
                <div>
                  <b>{next.doctorName}</b>
                  <small>{next.specialty}</small>
                </div>
              </div>
              <ul>
                <li>
                  <Icon name="cal" /> {showDay(next.date)}, {next.time}
                </li>
                {nextDoctor?.hospital && (
                  <li>
                    <Icon name="bld" /> {nextDoctor.hospital}
                  </li>
                )}
              </ul>
              <div className="visit-actions">
                <Link to={visitLink(next.id)}>View details</Link>
                <Link to={planned.length > 1 ? PATIENT_ROUTES.appointments : PATIENT_ROUTES.shared}>
                  {planned.length > 1 ? `${planned.length - 1} more planned` : 'Share records'}
                </Link>
              </div>
            </>
          ) : (
            <>
              <p className="visit-label">Your next visit</p>
              <p className="visit-when">Nothing planned</p>
              <p className="visit-text">
                {last
                  ? `You last saw ${last.doctorName} on ${showDay(last.date)}.`
                  : 'Find a doctor and pick a time that suits you.'}
              </p>
              <div className="visit-actions">
                <Link to={last ? BOOKING : PATIENT_ROUTES.doctors}>
                  {last ? 'Book a visit' : 'Find a doctor'}
                </Link>
                {last && <Link to={PATIENT_ROUTES.doctors}>Find a doctor</Link>}
              </div>
            </>
          )}
        </div>

        <div className="card home-list">
          <h2>Your health</h2>
          <ul>
            <li style={{ '--n': 0 } as CSSProperties}>
              <Link to={PATIENT_ROUTES.settings} data-kind="Blood Tests">
                <Icon name="drop" />
                <span>
                  <small>Blood group</small>
                  <b>{profile.bloodGroup || 'Not added'}</b>
                </span>
              </Link>
            </li>
            {HEALTH.map(({ kind, label, icon }, index) => {
              const names = history.filter((item) => item.kind === kind).map(({ title }) => title);
              return (
                <li key={kind} style={{ '--n': index + 1 } as CSSProperties}>
                  <Link to={PATIENT_ROUTES.history} data-kind={kind} title={names.join(', ')}>
                    <Icon name={icon} />
                    <span>
                      <small>{label}</small>
                      <b>{names.join(', ') || 'None added'}</b>
                    </span>
                  </Link>
                </li>
              );
            })}
          </ul>
        </div>

        <div className="card home-list">
          <h2>{tasks.length ? 'To do' : 'All done'}</h2>
          {tasks.length ? (
            <ul>
              {tasks.map((task, index) => (
                <li key={task.id} style={{ '--n': index } as CSSProperties}>
                  <Link to={task.to}>
                    <Icon name={task.icon} />
                    <span>
                      <b>{task.title}</b>
                      <small>{task.text}</small>
                    </span>
                    <Icon name="arr" />
                  </Link>
                </li>
              ))}
            </ul>
          ) : (
            <div className="home-done">
              <svg viewBox="0 0 64 64" aria-hidden="true" focusable="false">
                <circle cx="32" cy="32" r="28" pathLength="1" />
                <path d="M20 33l8 8 16-18" pathLength="1" />
              </svg>
              <p>Nothing needs you right now.</p>
            </div>
          )}
        </div>
      </section>

      <RecentRecords />
    </>
  );
}
