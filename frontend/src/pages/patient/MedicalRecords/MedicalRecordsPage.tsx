import { useMemo, useState, type DragEvent } from 'react';
import { Link } from 'react-router-dom';
import { Icon } from '../../../components/patient/icons/Icon';
import { Chips } from '../../../components/patient/ui/Chips';
import { Dropdown } from '../../../components/patient/ui/Dropdown';
import { AddSheet, RecordSheet } from '../../../components/patient/ui/RecordSheet';
import { useApp } from '../../../context/AppStore';
import { CATEGORIES } from '../../../data/patientData';
import { PATIENT_ROUTES } from '../../../routes/paths';
import type { MedicalRecord } from '../../../types/clinic';
import { showDay } from '../../../utils/dates';
import { downloadRecord } from '../../../utils/downloadRecord';
import './MedicalRecordsPage.css';

const ALL = 'All Records';

/** The records of each year, in the order in which they are sorted. */
function byYear(records: MedicalRecord[]): [string, MedicalRecord[]][] {
  const years = new Map<string, MedicalRecord[]>();
  records.forEach((record) => {
    const year = record.recordDate.slice(0, 4) || 'No date';
    years.set(year, [...(years.get(year) ?? []), record]);
  });
  return [...years];
}

export default function MedicalRecordsPage() {
  const { records, filter, setFilter, openModal, removeRecord, notify } = useApp();
  const [query, setQuery] = useState('');
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');
  const [sort, setSort] = useState('newest');
  const [dragging, setDragging] = useState(false);
  const reversedDates = Boolean(fromDate && toDate && fromDate > toDate);
  const filtered = Boolean(query || fromDate || toDate || filter !== ALL);
  const searched = useMemo(() => {
    const term = query.trim().toLowerCase();
    return records
      .filter((record) => filter === ALL || record.category === filter)
      .filter((record) => {
        const searchable =
          `${record.title} ${record.provider} ${record.category} ${showDay(record.recordDate)} ${record.description} ${record.summary}`.toLowerCase();
        const dateKey = record.recordDate;
        return (
          (!term || searchable.includes(term)) &&
          (!fromDate || (dateKey && dateKey >= fromDate)) &&
          (!toDate || (dateKey && dateKey <= toDate))
        );
      })
      .sort((a, b) => {
        const diff = b.recordDate.localeCompare(a.recordDate);
        return sort === 'oldest' ? -diff : diff;
      });
  }, [records, filter, query, fromDate, toDate, sort]);

  const clearFilters = () => {
    setQuery('');
    setFromDate('');
    setToDate('');
    setFilter(ALL);
  };
  const download = async (record: MedicalRecord) => {
    const problem = await downloadRecord('patient', record);
    if (problem) notify(problem);
  };
  const requestDelete = (id: string, title: string) =>
    openModal({
      kind: 'confirm',
      title: 'Delete this medical record?',
      message: `"${title}" will be deleted and removed from any active shares.`,
      confirmLabel: 'Delete record',
      danger: true,
      onConfirm: async () => {
        notify((await removeRecord(id)) ?? 'Record deleted.');
      },
    });

  const holdsFiles = (event: DragEvent) => event.dataTransfer.types.includes('Files');
  let shown = 0;

  return (
    <div
      className="records"
      onDragOver={(event) => {
        if (!holdsFiles(event)) return;
        event.preventDefault();
        setDragging(true);
      }}
      onDragLeave={(event) => {
        // Also fires on the way from one element of the page to the next.
        if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setDragging(false);
      }}
      onDrop={(event) => {
        if (!holdsFiles(event)) return;
        event.preventDefault();
        setDragging(false);
        const files = Array.from(event.dataTransfer.files);
        if (files.length) openModal({ kind: 'upload', files });
      }}
    >
      <section className="card tools">
        <label className="tool tool-search">
          <Icon name="search" />
          <input
            type="search"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Search title, hospital or date"
            aria-label="Search medical records"
          />
        </label>
        <label className="tool">
          <span>From</span>
          <input
            type="date"
            value={fromDate}
            onChange={(event) => setFromDate(event.target.value)}
          />
        </label>
        <label className="tool">
          <span>To</span>
          <input type="date" value={toDate} onChange={(event) => setToDate(event.target.value)} />
        </label>
        <div className="tool">
          <Dropdown
            ariaLabel="Sort records"
            value={sort}
            options={[
              { label: 'Newest first', value: 'newest' },
              { label: 'Oldest first', value: 'oldest' },
            ]}
            onChange={setSort}
          />
        </div>
        <button
          type="button"
          className="page-btn is-main"
          onClick={() => openModal({ kind: 'upload' })}
        >
          <Icon name="up" /> Add a record
        </button>
        {reversedDates && (
          <p className="form-error" role="alert">
            The "From" date is after the "To" date.
          </p>
        )}
      </section>

      <div className="page-head">
        <Chips
          label="Type of record"
          value={filter}
          options={[ALL, ...CATEGORIES].map((value) => ({
            value,
            label: value === ALL ? 'All' : value,
            count:
              value === ALL
                ? records.length
                : records.filter(({ category }) => category === value).length,
          }))}
          onChange={setFilter}
        />
        {filtered && (
          <button type="button" className="page-link" onClick={clearFilters}>
            Clear filters
          </button>
        )}
      </div>

      {/* A new key lets the sheets come in again. */}
      <div key={`${filter} ${sort}`}>
        {!filtered && !records.length && (
          <ul className="sheets">
            <AddSheet
              index={0}
              title="Add your first record"
              text="Press here, or drop a file anywhere on this page. PDF, JPG or PNG."
            />
          </ul>
        )}
        {byYear(searched).map(([year, found], group) => (
          <section className="records-year" key={year}>
            <h2>{year}</h2>
            <ul className="sheets">
              {!filtered && group === 0 && (
                <AddSheet
                  index={shown++}
                  title="Add a record"
                  text="Press here, or drop a file anywhere on this page. PDF, JPG or PNG."
                />
              )}
              {found.map((record) => (
                <RecordSheet key={record.id} record={record} index={shown++}>
                  <button
                    type="button"
                    aria-label={`Download ${record.title}`}
                    title="Download"
                    onClick={() => void download(record)}
                  >
                    <Icon name="dl" />
                  </button>
                  <button
                    type="button"
                    aria-label={`Share ${record.title}`}
                    title="Share"
                    onClick={() => openModal({ kind: 'share', recordId: record.id })}
                  >
                    <Icon name="share" />
                  </button>
                  <button
                    type="button"
                    className="is-danger"
                    aria-label={`Delete ${record.title}`}
                    title="Delete"
                    onClick={() => requestDelete(record.id, record.title)}
                  >
                    <Icon name="trash" />
                  </button>
                </RecordSheet>
              ))}
            </ul>
          </section>
        ))}
        {filtered && !searched.length && !reversedDates && (
          <p className="page-empty">No records match these filters.</p>
        )}
      </div>

      <p className="page-note">
        <Icon name="lock" />
        <span>
          Only you can open your records, and the doctors you share them with.{' '}
          <Link to={PATIENT_ROUTES.shared}>See who has access</Link>
        </span>
      </p>

      {dragging && (
        <div className="records-drop" aria-hidden="true">
          <div>
            <Icon name="up" />
            <b>Drop the files to add them</b>
            <small>PDF, JPG or PNG</small>
          </div>
        </div>
      )}
    </div>
  );
}
