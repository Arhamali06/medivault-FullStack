import { useState, type CSSProperties } from 'react';
import { Switch } from '../../../components/doctor/ui/Bits';
import { Icon } from '../../../components/patient/icons/Icon';
import { useDoctor } from '../../../context/DoctorStore';
import type { Availability, DaySchedule } from '../../../types/doctor';
import { todayKey } from '../../../utils/dates';
import { formatRange } from '../../../utils/schedule';
import { SlotModal } from './SlotModal';

const MESSAGE_LIMIT = 200;
/** Part of the day that is always drawn, in minutes after midnight. */
const EARLY = 480;
const LATE = 1200;

const shortTime = (minutes: number) => {
  const hour = Math.floor(minutes / 60);
  const rest = minutes % 60;
  return `${hour % 12 || 12}${rest ? `:${String(rest).padStart(2, '0')}` : ''} ${hour % 24 < 12 ? 'AM' : 'PM'}`;
};
const hoursOf = (day: DaySchedule) => {
  const hours = day.slots.reduce((sum, slot) => sum + slot.to - slot.from, 0) / 60;
  return `${Number(hours.toFixed(1))} ${hours === 1 ? 'hour' : 'hours'}`;
};

interface AvailabilityPanelProps {
  draft: Availability;
  onChange: (draft: Availability) => void;
}

/** Edits a draft; nothing applies to bookings until "Save changes". */
export function AvailabilityPanel({ draft, onChange }: AvailabilityPanelProps) {
  const { availability, saveAvailability, openModal, notify } = useDoctor();
  const [editing, setEditing] = useState<{ day: number; slot?: number } | null>(null);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const today = todayKey();
  const { vacation } = draft;
  const dirty = JSON.stringify(draft) !== JSON.stringify(availability);

  const all = draft.week.flatMap((day) => day.slots);
  const from = Math.floor(Math.min(EARLY, ...all.map((slot) => slot.from)) / 60) * 60;
  const to = Math.ceil(Math.max(LATE, ...all.map((slot) => slot.to)) / 60) * 60;
  const place = (minutes: number) => `${((minutes - from) / (to - from)) * 100}%`;
  const marks: number[] = [];
  for (let at = Math.ceil(from / 120) * 120; at <= to; at += 120) marks.push(at);

  const change = (changes: Partial<Availability>) => {
    setError('');
    onChange({ ...draft, ...changes });
  };
  const changeDay = (index: number, changes: Partial<DaySchedule>) =>
    change({
      week: draft.week.map((day, i) => (i === index ? { ...day, ...changes } : day)),
    });

  const source = draft.week.find((day) => day.enabled && day.slots.length);
  const applyToAll = () => {
    if (!source) {
      notify('Add hours to a day first.');
      return;
    }
    openModal({
      kind: 'confirm',
      title: 'Use the same hours on all working days?',
      message: `The hours of ${source.day} will replace the hours of every day that is switched on. Off days stay off.`,
      confirmLabel: 'Use everywhere',
      onConfirm: () => {
        change({
          week: draft.week.map((day) => (day.enabled ? { ...day, slots: source.slots } : day)),
        });
        notify(`The hours of ${source.day} were copied. Save to apply them.`);
      },
    });
  };

  const save = async () => {
    const empty = draft.week.find((day) => day.enabled && !day.slots.length);
    if (empty) {
      setError(`Add hours for ${empty.day}, or switch the day off.`);
      return;
    }
    if (vacation.enabled) {
      if (!vacation.from || !vacation.to) {
        setError('Choose both dates of your vacation.');
        return;
      }
      if (vacation.to < vacation.from) {
        setError('The vacation cannot end before it starts.');
        return;
      }
      if (vacation.to < today) {
        setError('The vacation dates are in the past.');
        return;
      }
    }
    setSaving(true);
    const problem = await saveAvailability({ ...draft, message: draft.message.trim() });
    setSaving(false);
    if (problem) setError(problem);
    else notify('Schedule changes saved.');
  };

  return (
    <div className="hours">
      <section className="card panel">
        <div className="panel-head">
          <h2>Your week</h2>
          <button type="button" className="page-link" onClick={applyToAll}>
            Same hours on all days
          </button>
          <p>Press the hours of a day to change them. Patients can only book inside them.</p>
        </div>
        <ul className="hours-week">
          {draft.week.map((day, index) => (
            <li
              key={day.day}
              className={day.enabled ? undefined : 'is-off'}
              style={{ '--n': index } as CSSProperties}
            >
              <Switch
                label={`${day.day} available`}
                checked={day.enabled}
                onChange={(enabled) => changeDay(index, { enabled })}
              />
              <span className="hours-day">
                <b>{day.day}</b>
                <small>
                  {!day.enabled ? 'Off' : day.slots.length ? hoursOf(day) : 'No hours yet'}
                </small>
              </span>
              <div className="hours-track">
                {marks.map((at) => (
                  <i key={at} style={{ left: place(at) }} aria-hidden="true" />
                ))}
                {day.enabled &&
                  day.slots.map((slot, slotIndex) => (
                    <button
                      key={slot.from}
                      type="button"
                      style={{
                        left: place(slot.from),
                        width: `${((slot.to - slot.from) / (to - from)) * 100}%`,
                      }}
                      aria-label={`Edit ${day.day} ${formatRange(slot)}`}
                      onClick={() => setEditing({ day: index, slot: slotIndex })}
                    >
                      {shortTime(slot.from)} – {shortTime(slot.to)}
                    </button>
                  ))}
              </div>
              <button
                type="button"
                className="round"
                aria-label={`Add hours on ${day.day}`}
                disabled={!day.enabled}
                onClick={() => setEditing({ day: index })}
              >
                <Icon name="plus" />
              </button>
              <button
                type="button"
                className="round is-no"
                aria-label={`Remove all hours of ${day.day}`}
                disabled={!day.enabled || !day.slots.length}
                onClick={() => changeDay(index, { slots: [] })}
              >
                <Icon name="trash" />
              </button>
            </li>
          ))}
        </ul>
        <div className="hours-scale" aria-hidden="true">
          {marks.map((at) => (
            <small key={at} style={{ left: place(at) }}>
              {shortTime(at)}
            </small>
          ))}
        </div>
      </section>

      <div className="hours-side">
        <section className="card panel">
          <div className="panel-head has-switch">
            <h2>Closed today</h2>
            <Switch
              label="Mark today as unavailable"
              checked={draft.unavailableOn === today}
              onChange={(on) => change({ unavailableOn: on ? today : '' })}
            />
            <p>No new visits can be booked for today. Agreed visits stay.</p>
          </div>
          <label className="hours-message">
            Message for patients, if you like
            <textarea
              rows={3}
              maxLength={MESSAGE_LIMIT}
              value={draft.message}
              onChange={(event) => change({ message: event.target.value })}
            />
            <small>
              {draft.message.length}/{MESSAGE_LIMIT}
            </small>
          </label>
        </section>
        <section className="card panel">
          <div className="panel-head has-switch">
            <h2>Vacation</h2>
            <Switch
              label="Enable vacation mode"
              checked={vacation.enabled}
              onChange={(enabled) => change({ vacation: { ...vacation, enabled } })}
            />
            <p>Nobody can book a visit between these days.</p>
          </div>
          <div className="hours-dates">
            <label>
              First day
              <input
                type="date"
                min={today}
                value={vacation.from}
                onChange={(event) =>
                  change({ vacation: { ...vacation, from: event.target.value } })
                }
              />
            </label>
            <label>
              Last day
              <input
                type="date"
                min={vacation.from || today}
                value={vacation.to}
                onChange={(event) => change({ vacation: { ...vacation, to: event.target.value } })}
              />
            </label>
          </div>
        </section>
      </div>

      {(dirty || error) && (
        <div className="save-bar">
          {error ? (
            <p className="form-error" role="alert">
              {error}
            </p>
          ) : (
            <p>You have changes that are not saved yet.</p>
          )}
          <button
            type="button"
            className="page-btn"
            onClick={() => {
              setError('');
              onChange(availability);
            }}
          >
            Discard
          </button>
          <button
            type="button"
            className="page-btn is-main"
            disabled={!dirty || saving}
            onClick={save}
          >
            {saving ? 'Saving...' : 'Save changes'}
          </button>
        </div>
      )}

      {editing && (
        <SlotModal
          day={draft.week[editing.day]}
          index={editing.slot}
          onClose={() => setEditing(null)}
          onSave={(slots) => {
            changeDay(editing.day, { slots });
            setEditing(null);
          }}
        />
      )}
    </div>
  );
}
