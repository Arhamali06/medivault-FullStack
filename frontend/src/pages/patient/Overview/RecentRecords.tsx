import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Icon } from '../../../components/patient/icons/Icon';
import { Chips } from '../../../components/patient/ui/Chips';
import { AddSheet, RecordSheet } from '../../../components/patient/ui/RecordSheet';
import { useApp } from '../../../context/AppStore';
import { CATEGORIES } from '../../../data/patientData';
import { PATIENT_ROUTES } from '../../../routes/paths';

const ALL = 'All Records';
const SHOWN = 4;

/** The newest records, for all types or one of them. */
export function RecentRecords() {
  const { records, setFilter } = useApp();
  const navigate = useNavigate();
  const [type, setType] = useState(ALL);
  const types = CATEGORIES.map((value) => ({
    value,
    count: records.filter(({ category }) => category === value).length,
  })).filter(({ count }) => count);
  // The last record of a type may have been deleted.
  const chosen = types.some(({ value }) => value === type) ? type : ALL;
  const found = records.filter(({ category }) => chosen === ALL || category === chosen);

  return (
    <section className="page-reveal">
      <header className="page-head">
        <h2>Your records</h2>
        {types.length > 1 && (
          <Chips
            label="Type of record"
            value={chosen}
            options={[{ value: ALL, label: 'All', count: records.length }, ...types]}
            onChange={setType}
          />
        )}
        {records.length > 0 && (
          <button
            type="button"
            className="page-link"
            onClick={() => {
              setFilter(chosen);
              navigate(PATIENT_ROUTES.records);
            }}
          >
            View all <Icon name="arr" />
          </button>
        )}
      </header>
      {/* A new key lets the sheets come in again. */}
      <ul className="sheets" key={chosen}>
        {found.slice(0, SHOWN).map((record, index) => (
          <RecordSheet key={record.id} record={record} index={index} />
        ))}
        {found.length < SHOWN && (
          <AddSheet
            index={found.length}
            title={records.length ? 'Add a record' : 'Add your first record'}
            text="A PDF or a photo of the paper"
          />
        )}
      </ul>
    </section>
  );
}
