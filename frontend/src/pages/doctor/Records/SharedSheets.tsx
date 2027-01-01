import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Pagination, paginate } from '../../../components/doctor/ui/Pagination';
import { Icon } from '../../../components/patient/icons/Icon';
import { Chips } from '../../../components/patient/ui/Chips';
import { Dropdown } from '../../../components/patient/ui/Dropdown';
import { Sheet } from '../../../components/patient/ui/RecordSheet';
import { useDoctor, type SharedRecord } from '../../../context/DoctorStore';
import { DOCTOR_ROUTES } from '../../../routes/paths';
import { dateKeyFromToday } from '../../../utils/dates';

const ALL = 'All';
const CATEGORIES = ['Blood Tests', 'Reports', 'Prescriptions', 'Discharge Summaries', 'Other'];
const PERIODS = [
  { label: 'Any time', value: '0' },
  { label: 'Last 30 days', value: '30' },
  { label: 'Last 6 months', value: '183' },
  { label: 'Last 12 months', value: '365' },
];
const PAGE_SIZE = 9;

/** The records one patient shares with this doctor, as sheets of paper. */
export function SharedSheets({ records }: { records: SharedRecord[] }) {
  const navigate = useNavigate();
  const { openModal, downloadRecord } = useDoctor();
  const [category, setCategory] = useState(ALL);
  const [period, setPeriod] = useState('0');
  const [page, setPage] = useState(1);

  const since = period === '0' ? '' : dateKeyFromToday(-Number(period));
  const recent = records.filter((record) => record.recordDate >= since);
  const matching = recent.filter((record) => category === ALL || record.category === category);
  const { current, rows } = paginate(matching, page, PAGE_SIZE);

  if (!records.length) {
    return (
      <p className="page-empty">
        This patient has not shared any records with you. You can ask for them under “Requests”.
      </p>
    );
  }
  return (
    <>
      <div className="sheet-filter">
        <Chips
          label="Type of record"
          value={category}
          options={[
            { value: ALL, count: recent.length },
            ...CATEGORIES.map((value) => ({
              value,
              count: recent.filter((record) => record.category === value).length,
            })).filter(({ value, count }) => count || value === category),
          ]}
          onChange={(value) => {
            setCategory(value);
            setPage(1);
          }}
        />
        <div className="tool">
          <Icon name="cal" />
          <Dropdown
            ariaLabel="Period"
            value={period}
            options={PERIODS}
            onChange={(value) => {
              setPeriod(value);
              setPage(1);
            }}
          />
        </div>
      </div>
      {rows.length ? (
        <ul className="sheets" key={`${category} ${period} ${current}`}>
          {rows.map((record, index) => (
            <Sheet
              key={record.id}
              record={record}
              index={index}
              onOpen={() => openModal({ kind: 'record', id: record.id })}
              text={
                record.summary ? (
                  <p>{record.summary}</p>
                ) : (
                  <small className="sheet-none">No AI summary yet</small>
                )
              }
            >
              <button
                type="button"
                aria-label={`Summarize ${record.title} with AI`}
                title="Summarize with AI"
                onClick={() =>
                  navigate(`${DOCTOR_ROUTES.assistant}?reports=${encodeURIComponent(record.id)}`)
                }
              >
                <Icon name="spark" />
              </button>
              {record.permission === 'View and Download' ? (
                <button
                  type="button"
                  aria-label={`Download ${record.title}`}
                  title="Download"
                  onClick={() => void downloadRecord(record)}
                >
                  <Icon name="dl" />
                </button>
              ) : (
                <small className="sheet-locked">
                  <Icon name="lock" /> View only
                </small>
              )}
            </Sheet>
          ))}
        </ul>
      ) : (
        <p className="page-empty">No record of this type in the chosen period.</p>
      )}
      {matching.length > PAGE_SIZE && (
        <Pagination
          page={current}
          pageSize={PAGE_SIZE}
          total={matching.length}
          noun="records"
          onChange={setPage}
        />
      )}
    </>
  );
}
