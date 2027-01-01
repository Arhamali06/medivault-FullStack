import { useState } from 'react';
import { AccountTag, SearchField, SelectField, UserCell } from '../../../components/admin/ui/Bits';
import { DataTable, type Column } from '../../../components/admin/ui/DataTable';
import { ActionMenu } from '../../../components/doctor/ui/ActionMenu';
import { Icon } from '../../../components/patient/icons/Icon';
import { Chips } from '../../../components/patient/ui/Chips';
import { useAdmin } from '../../../context/AdminStore';
import { useAdminActions } from '../../../hooks/useAdminActions';
import type { AdminPatient } from '../../../types/admin';
import { dayOf } from '../../../utils/analytics';
import { dateKeyFromToday } from '../../../utils/dates';
import { formatAgo, formatDay } from '../../../utils/schedule';

const ANY_STATUS = 'All';
const STATUSES = ['Active', 'Inactive', 'Suspended'];
const PERIODS = [
  { value: '0', label: 'Registered any time' },
  { value: '7', label: 'Last 7 days' },
  { value: '30', label: 'Last 30 days' },
  { value: '90', label: 'Last 90 days' },
  { value: '365', label: 'Last 12 months' },
];

const COLUMNS: Column<AdminPatient>[] = [
  { label: 'Patient', render: (patient) => <UserCell user={patient} /> },
  { label: 'Patient ID', render: (patient) => patient.pid },
  {
    label: 'Phone',
    render: (patient) => <span className="table-nowrap">{patient.phone || 'Not added'}</span>,
  },
  { label: 'Registered', render: (patient) => formatDay(dayOf(patient.registeredAt)) },
  { label: 'Status', render: (patient) => <AccountTag status={patient.status} /> },
  {
    label: 'Last sign-in',
    render: (patient) => (patient.lastLoginAt ? formatAgo(patient.lastLoginAt) : 'Never'),
  },
];

export default function PatientsPage() {
  const { patients, openModal } = useAdmin();
  const { menuFor } = useAdminActions();
  const [query, setQuery] = useState('');
  const [status, setStatus] = useState(ANY_STATUS);
  const [period, setPeriod] = useState('0');
  const [sort, setSort] = useState('newest');

  const since = dateKeyFromToday(-Number(period));
  const inPeriod = patients.filter(
    (patient) => period === '0' || dayOf(patient.registeredAt) > since,
  );
  const term = query.trim().toLowerCase();
  const shown = inPeriod
    .filter(
      (patient) =>
        (status === ANY_STATUS || patient.status === status) &&
        `${patient.name} ${patient.email} ${patient.pid}`.toLowerCase().includes(term),
    )
    .sort((a, b) =>
      sort === 'name'
        ? a.name.localeCompare(b.name)
        : (sort === 'newest' ? -1 : 1) * a.registeredAt.localeCompare(b.registeredAt),
    );

  return (
    <>
      <div className="page-head">
        <Chips
          label="Account status"
          value={status}
          onChange={setStatus}
          options={[
            { value: ANY_STATUS, label: 'All', count: inPeriod.length },
            ...STATUSES.map((value) => ({
              value,
              count: inPeriod.filter((patient) => patient.status === value).length,
            })),
          ]}
        />
      </div>
      <section className="card tools">
        <SearchField label="Search by name, email or ID" value={query} onChange={setQuery} />
        <SelectField
          label="Registration period"
          value={period}
          options={PERIODS}
          onChange={setPeriod}
        />
        <SelectField
          label="Sort by"
          value={sort}
          options={[
            { value: 'newest', label: 'Newest first' },
            { value: 'oldest', label: 'Oldest first' },
            { value: 'name', label: 'Name' },
          ]}
          onChange={setSort}
        />
      </section>
      <DataTable
        key={[status, period, term, sort].join('|')}
        noun="patients"
        columns={COLUMNS}
        rows={shown}
        empty="No patients match these filters."
        onClearFilters={() => {
          setQuery('');
          setStatus(ANY_STATUS);
          setPeriod('0');
        }}
        actions={(patient) => (
          <>
            <button
              type="button"
              className="page-btn small"
              onClick={() => openModal({ kind: 'user', id: patient.id })}
            >
              View
            </button>
            <ActionMenu label={`More actions for ${patient.name}`} items={menuFor(patient)} />
          </>
        )}
      />
      <p className="page-note">
        <Icon name="lock" />
        You manage accounts here. Medical records, prescriptions and allergies are not visible to
        administrators.
      </p>
    </>
  );
}
