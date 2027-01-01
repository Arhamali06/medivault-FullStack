import { useMemo, useState } from 'react';
import { SelectField } from '../../../components/admin/ui/Bits';
import {
  BarList,
  Donut,
  Legend,
  TimeChart,
  type Series,
} from '../../../components/admin/ui/Charts';
import { PeriodPicker, usePeriod } from '../../../components/admin/ui/PeriodPicker';
import { Icon } from '../../../components/patient/icons/Icon';
import type { IconName } from '../../../components/patient/icons/iconNames';
import { Chips } from '../../../components/patient/ui/Chips';
import { Figures } from '../../../components/staff/Figures';
import { useAdmin } from '../../../context/AdminStore';
import { CHART } from '../../../data/adminOptions';
import {
  bucketsOf,
  countIn,
  dayOf,
  inRange,
  percent,
  totalAt,
  unitFor,
  type Unit,
} from '../../../utils/analytics';
import { showMoment, todayKey } from '../../../utils/dates';
import { downloadCsv } from '../../../utils/downloadCsv';
import { formatDay } from '../../../utils/schedule';
import { createReport, type ReportKind } from './reports';
import { accountSlices, verificationSlices, visitSlices } from './slices';

type Tab = 'users' | 'appointments' | 'doctors' | 'reports';
const TABS: { value: Tab; label: string }[] = [
  { value: 'users', label: 'Users' },
  { value: 'appointments', label: 'Appointments' },
  { value: 'doctors', label: 'Doctors' },
  { value: 'reports', label: 'Reports' },
];
const REPORTS: { kind: ReportKind; label: string; text: string; icon: IconName }[] = [
  {
    kind: 'users',
    label: 'Users',
    text: 'Registrations and account status',
    icon: 'users',
  },
  {
    kind: 'appointments',
    label: 'Appointments',
    text: 'Bookings by period and status',
    icon: 'cal',
  },
  {
    kind: 'verification',
    label: 'Doctor verification',
    text: 'Applications and decisions',
    icon: 'shk',
  },
  {
    kind: 'activity',
    label: 'Activity',
    text: 'Events from the audit log',
    icon: 'pulse',
  },
];

export default function AnalyticsPage() {
  const { patients, doctors, users, visits, audit, notify } = useAdmin();
  const [tab, setTab] = useState<Tab>('users');
  const [group, setGroup] = useState('auto');
  const [kind, setKind] = useState<ReportKind>('users');
  const period = usePeriod();
  const { range } = period;

  const unit: Unit = group === 'auto' ? unitFor(range) : (group as Unit);
  const buckets = bucketsOf(range, unit);
  const labels = buckets.map((bucket) => bucket.label);
  const valid = buckets.length > 0;

  const patientDays = patients.map((item) => dayOf(item.registeredAt));
  const doctorDays = doctors.map((item) => dayOf(item.registeredAt));
  const newPatients = countIn(patientDays, buckets);
  const newDoctors = countIn(doctorDays, buckets);
  const sum = (values: number[]) => values.reduce((total, value) => total + value, 0);
  const growthSeries: Series[] = [
    { name: 'Patients', color: CHART.green, values: totalAt(patientDays, buckets) },
    { name: 'Doctors', color: CHART.blue, values: totalAt(doctorDays, buckets) },
  ];

  const booked = valid ? visits.filter((visit) => inRange(dayOf(visit.bookedAt), range)) : [];
  const bookedDays = booked.map((visit) => dayOf(visit.bookedAt));
  const heldDays = visits
    .filter((visit) => visit.status === 'Completed')
    .map((visit) => visit.date);
  const completed = booked.filter((visit) => visit.status === 'Completed').length;
  const busiest = [...new Set(booked.map((visit) => visit.doctorName))]
    .map<[string, number]>((name) => [
      name,
      booked.filter((visit) => visit.doctorName === name).length,
    ])
    .sort((a, b) => b[1] - a[1])
    .slice(0, 7);

  const specialties = [...new Set(doctors.map((doctor) => doctor.specialty))]
    .map<[string, number]>((name) => [
      name,
      doctors.filter((doctor) => doctor.specialty === name).length,
    ])
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
  const decided = (verification: 'Verified' | 'Rejected') =>
    doctors.filter(
      (doctor) =>
        doctor.verification === verification &&
        inRange(dayOf(doctor.application.reviewedAt), range),
    );
  const approved = decided('Verified');
  const rejected = decided('Rejected');
  const verified = doctors.filter((doctor) => doctor.verification === 'Verified').length;
  const active = users.filter((user) => user.status === 'Active').length;

  const report = useMemo(
    () => createReport(kind, { patients, doctors, visits, audit }, range, unit),
    [kind, patients, doctors, visits, audit, range, unit],
  );
  const exportCsv = () => {
    downloadCsv(`medivault-${kind}-report-${todayKey()}.csv`, report.header, report.rows);
    notify(`${report.title} exported.`);
  };
  const print = () => {
    // The browser suggests the page title as the name of the PDF.
    const { title } = document;
    document.title = `MediVault ${report.title} ${todayKey()}`;
    window.print();
    document.title = title;
  };

  const chart = (label: string, name: string, color: string, values: number[]) => (
    <TimeChart kind="bar" label={label} labels={labels} series={[{ name, color, values }]} />
  );

  return (
    <>
      <div className="page-head">
        <Chips<Tab> label="Analytics" value={tab} options={TABS} onChange={setTab} />
        <div className="head-actions">
          <PeriodPicker value={period} />
          <SelectField
            label="Group by"
            value={group}
            options={[
              { value: 'auto', label: 'Group: automatic' },
              { value: 'month', label: 'By month' },
              { value: 'year', label: 'By year' },
            ]}
            onChange={setGroup}
          />
        </div>
      </div>

      {tab === 'users' && (
        <>
          <section className="card panel figures-card">
            <Figures
              figures={[
                { value: patients.length, label: 'Patients' },
                { value: doctors.length, label: 'Doctors' },
                {
                  value: sum(newPatients) + sum(newDoctors),
                  label: 'New people',
                  hint: 'in this period',
                },
                {
                  value: percent(active, users.length),
                  unit: '%',
                  label: 'Active accounts',
                },
              ]}
            />
          </section>
          <section className="charts">
            <div className="card panel is-wide">
              <div className="panel-head">
                <h2>Registered users</h2>
                <Legend series={growthSeries} />
                <p>All together at the end of each period</p>
              </div>
              <TimeChart
                kind="line"
                label="Registered patients and doctors"
                labels={labels}
                series={growthSeries}
              />
            </div>
            <div className="card panel">
              <div className="panel-head">
                <h2>New patients</h2>
                <p>In each period</p>
              </div>
              {chart('New patients', 'New patients', CHART.green, newPatients)}
            </div>
            <div className="card panel">
              <div className="panel-head">
                <h2>New doctors</h2>
                <p>In each period</p>
              </div>
              {chart('New doctors', 'New doctors', CHART.blue, newDoctors)}
            </div>
            <div className="card panel is-wide">
              <div className="panel-head">
                <h2>Active and suspended</h2>
                <p>All accounts today</p>
              </div>
              <Donut
                slices={accountSlices(users)}
                value={users.length.toLocaleString()}
                caption="Accounts"
              />
            </div>
          </section>
        </>
      )}

      {tab === 'appointments' && (
        <>
          <section className="card panel figures-card">
            <Figures
              figures={[
                { value: visits.length, label: 'Appointments' },
                {
                  value: booked.length,
                  label: 'Booked',
                  hint: 'in this period',
                },
                {
                  value: percent(completed, booked.length),
                  unit: '%',
                  label: 'Completed',
                  hint: 'of those booked',
                },
                {
                  value: booked.filter((visit) => ['Cancelled', 'Rejected'].includes(visit.status))
                    .length,
                  label: 'Cancelled or rejected',
                  hint: 'of those booked',
                },
              ]}
            />
          </section>
          <section className="charts">
            <div className="card panel">
              <div className="panel-head">
                <h2>Booked</h2>
                <p>By the day of booking</p>
              </div>
              {chart('Booked appointments', 'Booked', CHART.violet, countIn(bookedDays, buckets))}
            </div>
            <div className="card panel">
              <div className="panel-head">
                <h2>Completed</h2>
                <p>By the appointment date</p>
              </div>
              {chart(
                'Completed appointments',
                'Completed',
                CHART.green,
                countIn(heldDays, buckets),
              )}
            </div>
            <div className="card panel">
              <div className="panel-head">
                <h2>What became of them</h2>
                <p>Booked in this period</p>
              </div>
              <Donut
                slices={visitSlices(booked)}
                value={booked.length.toLocaleString()}
                caption="Booked"
              />
            </div>
            <div className="card panel">
              <div className="panel-head">
                <h2>Busiest doctors</h2>
                <p>Booked in this period</p>
              </div>
              <BarList bars={busiest} color={CHART.violet} />
            </div>
          </section>
        </>
      )}

      {tab === 'doctors' && (
        <>
          <section className="card panel figures-card">
            <Figures
              figures={[
                { value: doctors.length, label: 'Doctors' },
                { value: verified, label: 'Verified' },
                {
                  value: approved.length,
                  label: 'Approved',
                  hint: 'in this period',
                },
                {
                  value: rejected.length,
                  label: 'Rejected',
                  hint: 'in this period',
                },
              ]}
            />
          </section>
          <section className="charts">
            <div className="card panel">
              <div className="panel-head">
                <h2>Specializations</h2>
                <p>All doctors today</p>
              </div>
              <BarList bars={specialties} color={CHART.blue} />
            </div>
            <div className="card panel">
              <div className="panel-head">
                <h2>Verification</h2>
                <p>All doctors today</p>
              </div>
              <Donut
                slices={verificationSlices(doctors)}
                value={`${percent(verified, doctors.length)}%`}
                caption="Verified"
              />
            </div>
            <div className="card panel">
              <div className="panel-head">
                <h2>New doctors</h2>
                <p>In each period</p>
              </div>
              {chart('New doctors', 'New doctors', CHART.blue, newDoctors)}
            </div>
            <div className="card panel">
              <div className="panel-head">
                <h2>Approved doctors</h2>
                <p>By the day of the decision</p>
              </div>
              {chart(
                'Approved doctors',
                'Approved',
                CHART.green,
                countIn(
                  approved.map((doctor) => dayOf(doctor.application.reviewedAt)),
                  buckets,
                ),
              )}
            </div>
          </section>
        </>
      )}

      {tab === 'reports' && (
        <>
          <section className="a-reports" role="group" aria-label="Report">
            {REPORTS.map((item) => (
              <button
                key={item.kind}
                type="button"
                className={item.kind === kind ? 'on' : undefined}
                aria-pressed={item.kind === kind}
                onClick={() => setKind(item.kind)}
              >
                <Icon name={item.icon} />
                <span>
                  <b>{item.label}</b>
                  <small>{item.text}</small>
                </span>
              </button>
            ))}
          </section>
          <section className="card panel a-report">
            <div className="a-report-head">
              <div>
                <h2>{report.title}</h2>
                <small>
                  {valid
                    ? `${formatDay(range.from)} to ${formatDay(range.to)}, created ${showMoment(new Date().toISOString())}`
                    : 'Choose a start date that is before the end date.'}
                </small>
              </div>
              <div className="a-report-tools">
                <button
                  type="button"
                  className="page-btn is-main"
                  disabled={!valid}
                  onClick={exportCsv}
                >
                  <Icon name="dl" /> Save as CSV
                </button>
                <button type="button" className="page-btn" disabled={!valid} onClick={print}>
                  <Icon name="file" /> Save as PDF
                </button>
              </div>
            </div>
            {valid && (
              <>
                <dl className="a-summary">
                  {report.summary.map(([label, value]) => (
                    <div key={label}>
                      <dt>{label}</dt>
                      <dd>{value.toLocaleString()}</dd>
                    </div>
                  ))}
                </dl>
                <div className="a-report-table">
                  <table>
                    <thead>
                      <tr>
                        {report.header.map((name) => (
                          <th key={name}>{name}</th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {report.rows.map((row, index) => (
                        <tr key={index}>
                          {row.map((cell, column) => (
                            <td
                              key={column}
                              className={typeof cell === 'number' ? 'num' : undefined}
                            >
                              {typeof cell === 'number' ? cell.toLocaleString() : cell}
                            </td>
                          ))}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                {!report.rows.length && (
                  <p className="panel-empty">Nothing happened in this period.</p>
                )}
              </>
            )}
          </section>
          <p className="page-note">
            <Icon name="info" />
            “Save as PDF” opens the print window of your browser: choose “Save as PDF” there.
            Reports hold counts and account data, never medical data.
          </p>
        </>
      )}
    </>
  );
}
