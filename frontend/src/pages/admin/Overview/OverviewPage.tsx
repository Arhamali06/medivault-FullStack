import { useState } from 'react';
import { Link } from 'react-router-dom';
import { AuditList, RoleTag, UserAvatar } from '../../../components/admin/ui/Bits';
import { Donut, Legend, TimeChart, type Series } from '../../../components/admin/ui/Charts';
import { PeriodPicker, usePeriod } from '../../../components/admin/ui/PeriodPicker';
import { Icon } from '../../../components/patient/icons/Icon';
import { Chips } from '../../../components/patient/ui/Chips';
import { Figures } from '../../../components/staff/Figures';
import { useAdmin } from '../../../context/AdminStore';
import { CHART } from '../../../data/adminOptions';
import { ADMIN_ROUTES } from '../../../routes/paths';
import { bucketsOf, countIn, dayOf, percent, totalAt, unitFor } from '../../../utils/analytics';
import { dateKeyFromToday } from '../../../utils/dates';
import { greeting } from '../../../utils/greeting';
import { formatAgo } from '../../../utils/schedule';
import { verificationSlices, visitSlices } from '../Analytics/slices';
import '../../../styles/home.css';

const COMPARE = [
  { value: '7', label: '7 days' },
  { value: '30', label: '30 days' },
  { value: '90', label: '90 days' },
];
const SHOWN = 5;
const FACES = 5;
const count = (number: number, noun: string) => `${number} ${noun}${number === 1 ? '' : 's'}`;

export default function OverviewPage() {
  const { profile, patients, doctors, users, visits, audit, openModal } = useAdmin();
  const [compare, setCompare] = useState('30');
  const period = usePeriod();

  const since = dateKeyFromToday(-Number(compare));
  const added = (days: string[]) => days.filter((day) => day > since).length;
  const patientDays = patients.map((item) => dayOf(item.registeredAt));
  const doctorDays = doctors.map((item) => dayOf(item.registeredAt));
  const bookedDays = visits.map((item) => dayOf(item.bookedAt));
  const week = dateKeyFromToday(-7);
  const joined = [...patientDays, ...doctorDays].filter((day) => day > week).length;

  const queue = doctors
    .filter((item) => item.verification === 'Pending')
    .sort((a, b) => a.application.submittedAt.localeCompare(b.application.submittedAt));
  const verified = doctors.filter((item) => item.verification === 'Verified').length;
  const active = users.filter((item) => item.status === 'Active').length;
  const suspended = users.filter((item) => item.status === 'Suspended').length;

  const buckets = bucketsOf(period.range, unitFor(period.range));
  const series: Series[] = [
    { name: 'Patients', color: CHART.green, values: totalAt(patientDays, buckets) },
    { name: 'Doctors', color: CHART.blue, values: totalAt(doctorDays, buckets) },
  ];
  const isNew = [countIn(patientDays, buckets), countIn(doctorDays, buckets)];
  const newest = [...users]
    .sort((a, b) => b.registeredAt.localeCompare(a.registeredAt))
    .slice(0, SHOWN);

  return (
    <>
      <section className="card home">
        <div className="home-hello">
          <h2>
            {greeting()}, {profile.name === 'Super Admin' ? 'Admin' : profile.name}
          </h2>
          <p>
            {joined
              ? `${count(joined, 'person').replace('persons', 'people')} joined`
              : 'Nobody joined'}{' '}
            MediVault in the last seven days.{' '}
            {queue.length > 0 && (
              <Link to={`${ADMIN_ROUTES.doctors}?tab=pending`}>
                {count(queue.length, 'doctor')} {queue.length === 1 ? 'waits' : 'wait'} to be
                verified.
              </Link>
            )}
          </p>
        </div>
        <div className="page-head home-period">
          <Chips label="New in the last" value={compare} options={COMPARE} onChange={setCompare} />
        </div>
        <Figures
          figures={[
            {
              label: 'Patients',
              value: patients.length,
              hint: `${added(patientDays)} new in ${compare} days`,
              to: ADMIN_ROUTES.patients,
            },
            {
              label: 'Doctors',
              value: doctors.length,
              hint: `${added(doctorDays)} new in ${compare} days`,
              to: ADMIN_ROUTES.doctors,
            },
            {
              label: 'Appointments',
              value: visits.length,
              hint: `${added(bookedDays)} booked in ${compare} days`,
              to: ADMIN_ROUTES.appointments,
            },
            {
              label: 'Active accounts',
              value: percent(active, users.length),
              unit: '%',
              hint: `${active} of ${users.length}`,
              to: `${ADMIN_ROUTES.users}?status=Active`,
            },
            {
              label: 'Suspended',
              value: suspended,
              hint: suspended === 1 ? 'account' : 'accounts',
              to: `${ADMIN_ROUTES.users}?status=Suspended`,
            },
          ]}
        />
      </section>

      <div className="home-grid is-wide">
        <section className="visit">
          <p className="visit-label">Doctors to verify</p>
          {queue.length ? (
            <>
              <p className="visit-when">{queue.length} waiting</p>
              <div className="faces" aria-hidden="true">
                {queue.slice(0, FACES).map((doctor) => (
                  <UserAvatar key={doctor.id} user={doctor} size={50} />
                ))}
                {queue.length > FACES && <span className="d-ava">+{queue.length - FACES}</span>}
              </div>
              <p className="visit-text">
                {queue[0].name} has waited the longest (sent{' '}
                {formatAgo(queue[0].application.submittedAt)}).
              </p>
              <div className="visit-actions">
                <button
                  type="button"
                  onClick={() => openModal({ kind: 'review', id: queue[0].id })}
                >
                  Review first
                </button>
                <Link to={`${ADMIN_ROUTES.doctors}?tab=pending`}>See all</Link>
              </div>
            </>
          ) : (
            <>
              <p className="visit-when">All done</p>
              <p className="visit-text">New applications show up here.</p>
              <div className="visit-actions">
                <Link to={ADMIN_ROUTES.doctors}>Open doctors</Link>
              </div>
            </>
          )}
        </section>

        <section className="card panel">
          <div className="panel-head">
            <h2>Growth</h2>
            <Legend series={series} />
            <PeriodPicker value={period} />
          </div>
          <TimeChart
            kind="line"
            label="Registered patients and doctors"
            labels={buckets.map((bucket) => bucket.label)}
            series={series}
            details={(index) => [`New: ${isNew[0][index]} patients, ${isNew[1][index]} doctors`]}
          />
        </section>
      </div>

      <div className="home-grid is-four">
        <section className="card panel">
          <div className="panel-head">
            <h2>New people</h2>
            <Link className="page-link" to={ADMIN_ROUTES.users}>
              All users <Icon name="arr" />
            </Link>
          </div>
          <ul className="rows">
            {newest.map((user) => (
              <li key={user.id}>
                <button
                  type="button"
                  className="rows-main"
                  onClick={() => openModal({ kind: 'user', id: user.id })}
                >
                  <UserAvatar user={user} size={42} />
                  <span>
                    <b>{user.name}</b>
                    <small>{formatAgo(user.registeredAt)}</small>
                  </span>
                  <RoleTag role={user.role} />
                </button>
              </li>
            ))}
          </ul>
          {!newest.length && <p className="panel-empty">Nobody has an account yet.</p>}
        </section>

        <section className="card panel">
          <div className="panel-head">
            <h2>Latest activity</h2>
            <Link className="page-link" to={ADMIN_ROUTES.activity}>
              View all <Icon name="arr" />
            </Link>
          </div>
          <AuditList entries={audit.slice(0, SHOWN)} />
        </section>

        <section className="card panel">
          <div className="panel-head">
            <h2>Verification</h2>
          </div>
          <Donut
            slices={verificationSlices(doctors)}
            value={`${percent(verified, doctors.length)}%`}
            caption="verified"
          />
        </section>

        <section className="card panel">
          <div className="panel-head">
            <h2>Appointments</h2>
          </div>
          <Donut
            slices={visitSlices(visits)}
            value={visits.length.toLocaleString()}
            caption="in total"
          />
        </section>
      </div>
    </>
  );
}
