import { useState } from 'react';
import { AuditIcon, DateField, SearchField, SelectField } from '../../../components/admin/ui/Bits';
import { DataTable, type Column } from '../../../components/admin/ui/DataTable';
import { Icon } from '../../../components/patient/icons/Icon';
import { Chips } from '../../../components/patient/ui/Chips';
import { ADMIN_ID } from '../../../config/roles';
import { useAdmin } from '../../../context/AdminStore';
import { AUDIT_CATEGORIES, AUDIT_KINDS, type AuditCategory } from '../../../data/adminOptions';
import type { AuditEntry } from '../../../types/clinic';
import { dayOf, inRange } from '../../../utils/analytics';
import { showMoment, todayKey } from '../../../utils/dates';
import { downloadCsv } from '../../../utils/downloadCsv';

const ALL = 'All';
/** Short names for the buttons above the table. */
const CATEGORY_NAMES: Record<AuditCategory, string> = {
  'User Activities': 'New users',
  'Doctor Verification': 'Verification',
  'Account Management': 'Accounts',
  'Appointment Activities': 'Appointments',
  'Record Sharing Events': 'Sharing',
};

export default function ActivityPage() {
  const { audit, profile, userById, openModal, notify } = useAdmin();
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState<string>(ALL);
  const [range, setRange] = useState({ from: '', to: '' });
  const [sort, setSort] = useState('newest');

  const nameOf = (id: string): string =>
    id === ADMIN_ID ? `${profile.name} (Admin)` : id ? (userById(id)?.name ?? 'Unknown') : '-';

  const term = query.trim().toLowerCase();
  const found = audit.filter((entry) => {
    const { title } = AUDIT_KINDS[entry.kind];
    return (
      inRange(dayOf(entry.at), range) &&
      (!term ||
        `${title} ${entry.detail} ${nameOf(entry.actorId)} ${nameOf(entry.userId)}`
          .toLowerCase()
          .includes(term))
    );
  });
  const matching = found.filter(
    (entry) => category === ALL || AUDIT_KINDS[entry.kind].category === category,
  );
  const shown = sort === 'newest' ? matching : [...matching].reverse();

  const columns: Column<AuditEntry>[] = [
    {
      label: 'Activity',
      render: (entry) => (
        <div className="table-event">
          <AuditIcon entry={entry} />
          <span>
            <b>{AUDIT_KINDS[entry.kind].title}</b>
            <small className="table-line">{entry.detail}</small>
          </span>
        </div>
      ),
    },
    { label: 'Done by', render: (entry) => nameOf(entry.actorId) },
    { label: 'About', render: (entry) => nameOf(entry.userId) },
    {
      label: 'When',
      render: (entry) => <span className="table-nowrap">{showMoment(entry.at)}</span>,
    },
  ];
  const exportLog = () => {
    if (!shown.length) {
      notify('There are no activities to export.');
      return;
    }
    downloadCsv(
      `medivault-activity-${todayKey()}.csv`,
      ['Activity', 'Description', 'Performed by', 'Related user', 'Category', 'Date and time'],
      shown.map((entry) => [
        AUDIT_KINDS[entry.kind].title,
        entry.detail,
        nameOf(entry.actorId),
        nameOf(entry.userId),
        AUDIT_KINDS[entry.kind].category,
        showMoment(entry.at),
      ]),
    );
    notify(`${shown.length} activities exported.`);
  };

  return (
    <>
      <div className="page-head">
        <Chips
          label="Kind of activity"
          value={category}
          onChange={setCategory}
          options={[
            { value: ALL, count: found.length },
            ...AUDIT_CATEGORIES.map((value) => ({
              value: value as string,
              label: CATEGORY_NAMES[value],
              count: found.filter((entry) => AUDIT_KINDS[entry.kind].category === value).length,
            })),
          ]}
        />
        <div className="head-actions">
          <button type="button" className="page-btn" onClick={exportLog}>
            <Icon name="dl" /> Export as CSV
          </button>
        </div>
      </div>
      <section className="card tools">
        <SearchField label="Search activities or people" value={query} onChange={setQuery} />
        <DateField
          label="From"
          value={range.from}
          max={range.to || todayKey()}
          onChange={(from) => setRange({ ...range, from })}
        />
        <DateField
          label="To"
          value={range.to}
          min={range.from}
          max={todayKey()}
          onChange={(to) => setRange({ ...range, to })}
        />
        <SelectField
          label="Sort by"
          value={sort}
          options={[
            { value: 'newest', label: 'Newest first' },
            { value: 'oldest', label: 'Oldest first' },
          ]}
          onChange={setSort}
        />
      </section>
      <DataTable
        key={[category, range.from, range.to, term, sort].join('|')}
        noun="activities"
        columns={columns}
        rows={shown}
        empty="No activities match these filters."
        onClearFilters={() => {
          setQuery('');
          setCategory(ALL);
          setRange({ from: '', to: '' });
        }}
        actions={(entry) => {
          const about = userById(entry.userId) ?? userById(entry.actorId);
          return about ? (
            <button
              type="button"
              className="page-btn small"
              aria-label={`View ${about.name}`}
              onClick={() => openModal({ kind: 'user', id: about.id })}
            >
              View user
            </button>
          ) : null;
        }}
      />
      <p className="page-note">
        <Icon name="lock" />
        The log never holds the title or content of a medical record.
      </p>
    </>
  );
}
