import { useState } from 'react';
import { DateField, SearchField, SelectField, VisitTag } from '../../../components/admin/ui/Bits';
import { DataTable, type Column } from '../../../components/admin/ui/DataTable';
import { Chips } from '../../../components/patient/ui/Chips';
import { useAdmin } from '../../../context/AdminStore';
import type { AdminVisit, VisitStatus } from '../../../types/admin';
import { dayOf, inRange } from '../../../utils/analytics';
import { bySoonest } from '../../../utils/careStatus';
import { formatDay } from '../../../utils/schedule';

const ALL = 'All';
const STATUSES: VisitStatus[] = [
  'Pending',
  'Accepted',
  'Rejected',
  'Completed',
  'Cancelled',
  'No-show',
  'Expired',
];

const nowrap = (text: string) => <span className="table-nowrap">{text}</span>;
const COLUMNS: Column<AdminVisit>[] = [
  { label: 'ID', render: (visit) => <b className="table-nowrap">{visit.code}</b> },
  { label: 'Patient', render: (visit) => visit.patientName },
  {
    label: 'Doctor',
    render: (visit) => (
      <>
        {visit.doctorName}
        <small className="table-line">{visit.specialty}</small>
      </>
    ),
  },
  { label: 'Date', render: (visit) => nowrap(formatDay(visit.date)) },
  { label: 'Time', render: (visit) => nowrap(visit.time) },
  { label: 'Booked on', render: (visit) => nowrap(formatDay(dayOf(visit.bookedAt))) },
  { label: 'Status', render: (visit) => <VisitTag status={visit.status} /> },
];

export default function AppointmentsPage() {
  const { visits, openModal } = useAdmin();
  const [query, setQuery] = useState('');
  const [status, setStatus] = useState<string>(ALL);
  const [range, setRange] = useState({ from: '', to: '' });
  const [sort, setSort] = useState('latest');

  const term = query.trim().toLowerCase();
  const found = visits.filter(
    (visit) =>
      inRange(visit.date, range) &&
      `${visit.code} ${visit.patientName} ${visit.doctorName} ${visit.specialty}`
        .toLowerCase()
        .includes(term),
  );
  const shown = found
    .filter((visit) => status === ALL || visit.status === status)
    .sort((a, b) => {
      if (sort === 'booked') return b.bookedAt.localeCompare(a.bookedAt);
      if (sort === 'patient') return a.patientName.localeCompare(b.patientName);
      return sort === 'earliest' ? bySoonest(a, b) : bySoonest(b, a);
    });

  return (
    <>
      <div className="page-head">
        <Chips
          label="Status"
          value={status}
          onChange={setStatus}
          options={[
            { value: ALL, count: found.length },
            // Only what is there, so the row stays short.
            ...STATUSES.map((value) => ({
              value: value as string,
              count: found.filter((visit) => visit.status === value).length,
            })).filter(({ value, count }) => count || value === status),
          ]}
        />
      </div>
      <section className="card tools">
        <SearchField label="Search by patient, doctor or ID" value={query} onChange={setQuery} />
        <DateField
          label="From"
          value={range.from}
          max={range.to}
          onChange={(from) => setRange({ ...range, from })}
        />
        <DateField
          label="To"
          value={range.to}
          min={range.from}
          onChange={(to) => setRange({ ...range, to })}
        />
        <SelectField
          label="Sort by"
          value={sort}
          options={[
            { value: 'latest', label: 'Latest date first' },
            { value: 'earliest', label: 'Earliest date first' },
            { value: 'booked', label: 'Recently booked' },
            { value: 'patient', label: 'Patient name' },
          ]}
          onChange={setSort}
        />
      </section>
      <DataTable
        key={[status, range.from, range.to, term, sort].join('|')}
        noun="appointments"
        columns={COLUMNS}
        rows={shown}
        empty="No appointments match these filters."
        onClearFilters={() => {
          setQuery('');
          setStatus(ALL);
          setRange({ from: '', to: '' });
        }}
        actions={(visit) => (
          <button
            type="button"
            className="page-btn small"
            aria-label={`View appointment ${visit.code}`}
            onClick={() => openModal({ kind: 'visit', id: visit.id })}
          >
            View
          </button>
        )}
      />
    </>
  );
}
