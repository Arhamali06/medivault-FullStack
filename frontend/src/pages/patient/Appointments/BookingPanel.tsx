import { useState } from 'react';
import { Icon } from '../../../components/patient/icons/Icon';
import { Dropdown } from '../../../components/patient/ui/Dropdown';
import { useApp, type DayPlan } from '../../../context/AppStore';
import type { ClinicDoctor } from '../../../types/clinic';
import { dateKeyFromToday, fromDateKey, todayKey } from '../../../utils/dates';
import { doctorPhoto } from '../../../utils/doctorPhoto';

const MAX_REASON = 300;
const MAX_DAYS = 365;
const WEEK = 7;
const PARTS = [
  { name: 'Morning', has: (time: string) => /AM$/i.test(time) },
  { name: 'Afternoon', has: (time: string) => /^(12|0?[1-4]):.*PM$/i.test(time) },
  { name: 'Evening', has: (time: string) => /^(0?[5-9]|10|11):.*PM$/i.test(time) },
];

const offsetOf = (key: string): number =>
  Math.round((fromDateKey(key).getTime() - fromDateKey(todayKey()).getTime()) / 864e5);
const weekOf = (key: string): number => (key ? Math.max(0, Math.floor(offsetOf(key) / WEEK)) : 0);
const longDay = (key: string): string =>
  fromDateKey(key).toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' });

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
  const [week, setWeek] = useState(() => weekOf(date));
  const [time, setTime] = useState('');
  const [reason, setReason] = useState('');
  const [error, setError] = useState('');
  const [sending, setSending] = useState(false);

  const plan = planOf(doctorId, date);
  const freeSlots = plan.slots.filter((slot) => slot.free).length;
  // A slot that was taken in the meantime is no longer a choice.
  const chosen = plan.slots.some((slot) => slot.time === time && slot.free) ? time : '';
  const days = Array.from({ length: WEEK }, (_, index) => week * WEEK + index).filter(
    (offset) => offset <= MAX_DAYS,
  );

  const changeDate = (key: string) => {
    setDate(key);
    setWeek(weekOf(key));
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

          <div className="booking-head">
            <h3>Day</h3>
            <label className="booking-date">
              <input
                type="date"
                aria-label="Choose another date"
                min={todayKey()}
                max={dateKeyFromToday(MAX_DAYS)}
                value={date}
                onChange={(event) => changeDate(event.target.value)}
              />
            </label>
            <button
              type="button"
              className="booking-week"
              aria-label="Week before"
              disabled={!week}
              onClick={() => setWeek(week - 1)}
            >
              <Icon name="arr" />
            </button>
            <button
              type="button"
              className="booking-week"
              aria-label="Next week"
              disabled={(week + 1) * WEEK > MAX_DAYS}
              onClick={() => setWeek(week + 1)}
            >
              <Icon name="arr" />
            </button>
          </div>
          <div className="booking-days" role="group" aria-label="Day of the visit" key={week}>
            {days.map((offset) => {
              const key = dateKeyFromToday(offset);
              const day = fromDateKey(key);
              const free = planOf(doctorId, key).slots.some((slot) => slot.free);
              return (
                <button
                  key={key}
                  type="button"
                  aria-pressed={key === date}
                  aria-label={`${longDay(key)}${free ? '' : ', no free times'}`}
                  disabled={!free}
                  onClick={() => changeDate(key)}
                >
                  <small>
                    {offset ? day.toLocaleDateString('en-US', { weekday: 'short' }) : 'Today'}
                  </small>
                  <b>{day.getDate()}</b>
                  <small>{day.toLocaleDateString('en-US', { month: 'short' })}</small>
                </button>
              );
            })}
          </div>

          <h3>Time</h3>
          <div key={`${doctorId} ${date}`} className="booking-times">
            {PARTS.map(({ name, has }) => {
              const slots = plan.slots.filter((slot) => has(slot.time));
              if (!slots.length || !freeSlots) return null;
              return (
                <div key={name} role="group" aria-label={name}>
                  <small>{name}</small>
                  <div>
                    {slots.map((slot) => (
                      <button
                        type="button"
                        key={slot.time}
                        aria-pressed={chosen === slot.time}
                        disabled={!slot.free}
                        title={slot.free ? undefined : 'This time is not available'}
                        onClick={() => {
                          setTime(slot.time);
                          setError('');
                        }}
                      >
                        {slot.time}
                      </button>
                    ))}
                  </div>
                </div>
              );
            })}
            {!freeSlots && (
              <p className="booking-hint">
                {!date
                  ? 'Choose a day to see the available times.'
                  : plan.closed || 'No times are left on this day. Choose another one.'}
              </p>
            )}
          </div>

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
