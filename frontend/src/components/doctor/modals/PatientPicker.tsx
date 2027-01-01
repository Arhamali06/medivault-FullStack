import { useState } from 'react';
import type { DoctorPatient } from '../../../types/doctor';
import { Icon } from '../../patient/icons/Icon';
import { PatientAvatar } from '../ui/Avatars';

const SHOWN = 4;

interface PatientPickerProps {
  patients: DoctorPatient[];
  value: string;
  onChange: (id: string) => void;
}

/** Finds a patient by name or number; the chosen one stays as a card. */
export function PatientPicker({ patients, value, onChange }: PatientPickerProps) {
  const [query, setQuery] = useState('');
  const chosen = patients.find((item) => item.id === value);
  if (chosen) {
    return (
      <div className="who is-chosen">
        <PatientAvatar patient={chosen} size={46} />
        <span>
          <b>{chosen.name}</b>
          <small>{chosen.pid}</small>
        </span>
        <button type="button" className="m-btn small" onClick={() => onChange('')}>
          Change
        </button>
      </div>
    );
  }
  const wanted = query.trim().toLowerCase();
  const found = patients.filter((item) =>
    `${item.name} ${item.pid}`.toLowerCase().includes(wanted),
  );
  return (
    <div className="who-search">
      <label className="m-search">
        <Icon name="search" />
        <input
          type="search"
          aria-label="Search a patient"
          placeholder="Search by name or patient number"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          onKeyDown={(event) => {
            if (event.key !== 'Enter') return;
            event.preventDefault();
            if (found.length === 1) onChange(found[0].id);
          }}
        />
      </label>
      {found.slice(0, SHOWN).map((item) => (
        <button key={item.id} type="button" className="who" onClick={() => onChange(item.id)}>
          <PatientAvatar patient={item} size={40} />
          <span>
            <b>{item.name}</b>
            <small>{item.pid}</small>
          </span>
          <Icon name="chv" />
        </button>
      ))}
      <p className="booking-hint" aria-live="polite">
        {!patients.length
          ? 'You have no patients yet. Accepting a request adds the patient.'
          : !found.length
            ? 'No patient found.'
            : found.length > SHOWN
              ? `${found.length - SHOWN} more. Type a name to find them.`
              : ''}
      </p>
    </div>
  );
}
