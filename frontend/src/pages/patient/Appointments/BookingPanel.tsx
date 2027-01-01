import { useState } from 'react';
import { DayTime, longDay } from '../../../components/dialog/DayTime';
import { Dropdown } from '../../../components/patient/ui/Dropdown';
import { useApp, type DayPlan } from '../../../context/AppStore';
import type { ClinicDoctor } from '../../../types/clinic';
import { dateKeyFromToday, todayKey } from '../../../utils/dates';
import { doctorPhoto } from '../../../utils/doctorPhoto';

const MAX_REASON = 300;
/** The first day from tomorrow (or else today) with a free time, looking two months ahead. */
function firstDay(
  doctor: ClinicDoctor | undefined,
  planOf: (doctorId: string, date: string) => DayPlan,
): string {
  if (!doctor) return '';
  const free = (offset: number) =>
    planOf(doctor.id, dateKeyFromToday(offset)).slots.some((slot) => slot.free);
  for (let offset = 1; offset <= 60; offset += 1) {
    if (free(offset)) return dateKeyFromToday(offset);
  }
  return free(0) ? todayKey() : dateKeyFromToday(1);
}

interface BookingPanelProps {
  /** Id or name of the doctor the patient comes from, if any. */
  requested: string | null;
  onBooked: () => void;
}

/** Doctor, day, time and reason: sends the request for an appointment. */
export function BookingPanel({ requested, onBooked }: BookingPanelProps) {
  const { doctors, planOf, requestAppointment, notify } = useApp();
  const bookable = doctors.filter((item) => item.listed);
  const [doctorId, setDoctorId] = useState(
    () =>
      bookable.find((item) => item.id === requested || item.name === requested)?.id ??
      bookable[0]?.id ??
      '',
  );
  const doctor = doctors.find((item) => item.id === doctorId);
  const [date, setDate] = useState(() => firstDay(doctor, planOf));
  const [time, setTime] = useState('');
  const [reason, setReason] = useState('');
  const [error, setError] = useState('');
  const [sending, setSending] = useState(false);

  const plan = planOf(doctorId, date);
  // A slot that was taken in the meantime is no longer a choice.
  const chosen = plan.slots.some((slot) => slot.time === time && slot.free) ? time : '';

  const changeDate = (key: string) => {
    setDate(key);
    setTime('');
    setError('');
  };
  const changeDoctor = (id: string) => {
    setDoctorId(id);
    const stays = planOf(id, date).slots.some((slot) => slot.free);
    changeDate(
      stays
        ? date
        : firstDay(
            doctors.find((item) => item.id === id),
            planOf,
          ),
    );
  };
  const submit = async () => {
    if (!reason.trim()) {
      setError('Enter the reason for the appointment.');
      return;
    }
    setSending(true);
    const problem = await requestAppointment({ doctorId, date, time: chosen, reason });
    setSending(false);
    if (problem) {
      setError(problem);
      return;
    }
    setError('');
    setTime('');
    setReason('');
    onBooked();
    notify(`Request sent to ${doctor?.name}. You will see here when it is accepted.`);
  };

  return (
    <section className="card booking" aria-label="Book a visit">
      <h2>Book a visit</h2>
      {!bookable.length ? (
        <p className="booking-hint">No doctor can be booked yet. Please look again later.</p>
      ) : (
        <>
          <div className="booking-doctor">
            <img src={doctorPhoto(doctor)} alt="" key={doctorId} />
            <Dropdown
              ariaLabel="Choose a doctor for your appointment"
              value={doctorId}
              options={bookable.map((item) => ({
                label: `${item.name}, ${item.specialty}`,
                value: item.id,
              }))}
              onChange={changeDoctor}
            />
          </div>

          <DayTime
            key={doctorId}
            date={date}
            time={chosen}
            planOf={(key) => planOf(doctorId, key)}
            onChange={(key, slot) => {
              setDate(key);
              setTime(slot);
              setError('');
            }}
          />

          <label className="booking-reason">
            <h3>Reason</h3>
            <textarea
              rows={3}
              required
              maxLength={MAX_REASON}
              placeholder="Describe your symptoms or what you need"
              value={reason}
              onChange={(event) => {
                setReason(event.target.value);
                setError('');
              }}
            />
          </label>

          {error && (
            <p className="form-error" role="alert">
              {error}
            </p>
          )}
          <p className="booking-sum" aria-live="polite">
            {chosen ? (
              <>
                <b>
                  {longDay(date)}, {chosen}
                </b>{' '}
                with {doctor?.name}.{' '}
              </>
            ) : (
              'Choose a time to go on. '
            )}
            {doctor &&
              (doctor.fee === null
                ? 'The doctor has not listed a fee.'
                : `Fee: Rs. ${doctor.fee.toLocaleString()}.`)}
          </p>
          <button
            type="button"
            className="page-btn is-main booking-send"
            disabled={!doctorId || !date || !chosen || sending}
            onClick={submit}
          >
            {sending ? 'Sending...' : 'Request this visit'}
          </button>
          <p className="booking-hint">The time is yours once the doctor accepts the request.</p>
        </>
      )}
    </section>
  );
}
