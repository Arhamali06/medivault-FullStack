import { useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  AccountTag,
  RoleTag,
  SearchField,
  SelectField,
  UserCell,
} from '../../../components/admin/ui/Bits';
import { DataTable, type Column } from '../../../components/admin/ui/DataTable';
import { ActionMenu } from '../../../components/doctor/ui/ActionMenu';
import { Icon } from '../../../components/patient/icons/Icon';
import { Chips } from '../../../components/patient/ui/Chips';
import { useAdmin } from '../../../context/AdminStore';
import { useAdminActions } from '../../../hooks/useAdminActions';
import type { AdminUser } from '../../../types/admin';
import { downloadCsv } from '../../../utils/downloadCsv';
import { dayOf } from '../../../utils/analytics';
import { todayKey } from '../../../utils/dates';
import { formatAgo, formatDay } from '../../../utils/schedule';

const ANY_STATUS = 'Any status';
const STATUSES = [ANY_STATUS, 'Active', 'Inactive', 'Suspended'];
const ANY_ROLE = 'All';

const COLUMNS: Column<AdminUser>[] = [
  { label: 'User', render: (user) => <UserCell user={user} /> },
  {
    label: 'Phone',
    render: (user) => <span className="table-nowrap">{user.phone || 'Not added'}</span>,
  },
  { label: 'Role', render: (user) => <RoleTag role={user.role} /> },
  { label: 'Status', render: (user) => <AccountTag status={user.status} /> },
  { label: 'Registered', render: (user) => formatDay(dayOf(user.registeredAt)) },
  {
    label: 'Last sign-in',
    render: (user) => (user.lastLoginAt ? formatAgo(user.lastLoginAt) : 'Never'),
  },
];

export default function UsersPage() {
  const { users, patients, doctors, openModal, notify } = useAdmin();
  const { menuFor, changeStatus } = useAdminActions();
  const [params, setParams] = useSearchParams();
  const linked = params.get('status') ?? '';
  const status = STATUSES.includes(linked) ? linked : ANY_STATUS;
  const setStatus = (value: string) =>
    setParams(value === ANY_STATUS ? {} : { status: value }, {
      replace: true,
      preventScrollReset: true,
    });
  const [role, setRole] = useState(ANY_ROLE);
  const [query, setQuery] = useState('');
  const [sort, setSort] = useState('newest');
  const [chosen, setChosen] = useState<string[]>([]);

  const term = query.trim().toLowerCase();
  const digits = term.replace(/\D/g, '');
  const isPhone = /^[+\d\s()-]+$/.test(term) && digits !== '';
  const shown = users
    .filter(
      (user) =>
        (role === ANY_ROLE || user.role === role) &&
        (status === ANY_STATUS || user.status === status) &&
        (`${user.name} ${user.email}`.toLowerCase().includes(term) ||
          (isPhone && user.phone.replace(/\D/g, '').includes(digits))),
    )
    .sort((a, b) =>
      sort === 'name'
        ? a.name.localeCompare(b.name)
        : (sort === 'newest' ? -1 : 1) * a.registeredAt.localeCompare(b.registeredAt),
    );
  // Only what is still visible counts as selected, so a filter never leaves a hidden selection.
  const selected = shown.filter((user) => chosen.includes(user.id));

  const clearFilters = () => {
    setQuery('');
    setRole(ANY_ROLE);
    setStatus(ANY_STATUS);
  };
  const exportUsers = () => {
    const list = selected.length ? selected : shown;
    if (!list.length) {
      notify('There are no users to export.');
      return;
    }
    downloadCsv(
      `medivault-users-${todayKey()}.csv`,
      ['Name', 'Email', 'Phone', 'Role', 'Status', 'Registered', 'Last login'],
      list.map((user) => [
        user.name,
        user.email,
        user.phone,
        user.role,
        user.status,
        dayOf(user.registeredAt),
        user.lastLoginAt ? dayOf(user.lastLoginAt) : 'Never',
      ]),
    );
    notify(`${list.length} user${list.length === 1 ? '' : 's'} exported.`);
  };

  return (
    <>
      <div className="page-head">
        <Chips
          label="Kind of user"
          value={role}
          onChange={setRole}
          options={[
            { value: ANY_ROLE, label: 'All', count: users.length },
            { value: 'Patient', label: 'Patients', count: patients.length },
            { value: 'Doctor', label: 'Doctors', count: doctors.length },
          ]}
        />
        <div className="head-actions">
          <button type="button" className="page-btn" onClick={exportUsers}>
            <Icon name="dl" /> {selected.length ? 'Export selected' : 'Export as CSV'}
          </button>
        </div>
      </div>
      <section className="card tools">
        <SearchField label="Search by name, email or phone" value={query} onChange={setQuery} />
        <SelectField
          label="Account status"
          value={status}
          options={STATUSES}
          onChange={setStatus}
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

      {selected.length > 0 && (
        <div className="save-bar" role="status">
          <p>
            {selected.length} user{selected.length === 1 ? '' : 's'} selected
          </p>
          <button
            type="button"
            className="page-btn is-main"
            onClick={() => changeStatus(selected, 'Active', () => setChosen([]))}
          >
            <Icon name="okc" /> Reactivate
          </button>
          <button
            type="button"
            className="page-btn danger"
            onClick={() => changeStatus(selected, 'Suspended', () => setChosen([]))}
          >
            <Icon name="ban" /> Suspend
          </button>
          <button type="button" className="page-btn" onClick={() => setChosen([])}>
            Clear selection
          </button>
        </div>
      )}

      <DataTable
        key={[role, status, term, sort].join('|')}
        noun="users"
        columns={COLUMNS}
        rows={shown}
        empty="No users match these filters."
        onClearFilters={clearFilters}
        selection={{
          ids: selected.map((user) => user.id),
          onChange: setChosen,
          nameOf: (user) => user.name,
        }}
        actions={(user) => (
          <>
            <button
              type="button"
              className="page-btn small"
              onClick={() => openModal({ kind: 'user', id: user.id })}
            >
              View
            </button>
            <ActionMenu label={`More actions for ${user.name}`} items={menuFor(user)} />
          </>
        )}
      />
    </>
  );
}
