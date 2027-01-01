import { useState } from 'react';
import { Field, FormActions, FormError } from '../../../components/dialog/Form';
import { Modal } from '../../../components/patient/ui/Modal';
import { useSend } from '../../../hooks/useSend';
import type { DaySchedule, TimeRange } from '../../../types/doctor';
import { VISIT_MINUTES, formatRange } from '../../../utils/schedule';

const toInput = (minutes: number) =>
  `${String(Math.floor(minutes / 60)).padStart(2, '0')}:${String(minutes % 60).padStart(2, '0')}`;
const fromInput = (value: string) => {
  const [hours, minutes] = value.split(':').map(Number);
  return hours * 60 + minutes;
};

interface SlotModalProps {
  day: DaySchedule;
  /** Slot being edited; undefined adds a new one. */
  index?: number;
  onClose: () => void;
  onSave: (slots: TimeRange[]) => void;
}

/** Adds, changes or removes the hours of one day. */
export function SlotModal({ day, index, onClose, onSave }: SlotModalProps) {
  const current = index === undefined ? undefined : day.slots[index];
  const [from, setFrom] = useState(current ? toInput(current.from) : '');
  const [to, setTo] = useState(current ? toInput(current.to) : '');
  const others = day.slots.filter((_, i) => i !== index);

  const { error, submit, clearError } = useSend(() => {
    if (!from || !to) return 'Enter a start and an end time.';
    const slot = { from: fromInput(from), to: fromInput(to) };
    if (slot.to - slot.from < VISIT_MINUTES) {
      return `The end must be at least ${VISIT_MINUTES} minutes after the start.`;
    }
    const clash = others.find((other) => slot.from < other.to && other.from < slot.to);
    if (clash) return `This overlaps with ${formatRange(clash)}.`;
    onSave([...others, slot].sort((x, y) => x.from - y.from));
    return null;
  });

  return (
    <Modal
      title={`${current ? 'Edit' : 'Add'} ${day.day} hours`}
      note={`Patients can book visits of ${VISIT_MINUTES} minutes inside these hours.`}
      icon="clock"
      size="small"
      onClose={onClose}
    >
      <form onSubmit={submit} onChange={clearError} noValidate>
        <div className="m-two">
          <Field label="From">
            <input
              type="time"
              step={VISIT_MINUTES * 60}
              value={from}
              onChange={(event) => setFrom(event.target.value)}
            />
          </Field>
          <Field label="To">
            <input
              type="time"
              step={VISIT_MINUTES * 60}
              value={to}
              onChange={(event) => setTo(event.target.value)}
            />
          </Field>
        </div>
        <FormError text={error} />
        <FormActions submit={current ? 'Update' : 'Add'} onCancel={onClose}>
          {current && (
            <button type="button" className="m-btn is-red" onClick={() => onSave(others)}>
              Remove
            </button>
          )}
        </FormActions>
      </form>
    </Modal>
  );
}
