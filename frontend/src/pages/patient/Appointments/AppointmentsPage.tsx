import { useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Icon } from '../../../components/patient/icons/Icon';
import { Chips } from '../../../components/patient/ui/Chips';
import { useApp } from '../../../context/AppStore';
import type { Appointment } from '../../../types/clinic';
import { bySoonest, isOpenRequest, isUpcoming, statusOf } from '../../../utils/careStatus';
import { BookingPanel } from './BookingPanel';
import { VisitCard } from './VisitCard';
import '../../../styles/tickets.css';
import './AppointmentsPage.css';

type Tab = 'Upcoming' | 'Requested' | 'Past' | 'Closed';
const TABS: Tab[] = ['Upcoming', 'Requested', 'Past', 'Closed'];
const EMPTY: Record<Tab, string> = {
  Upcoming: 'No visit is planned. Choose a day and a time to book one.',
  Requested: 'No request is waiting for an answer.',
  Past: 'You have no past visits.',
  Closed: 'No cancelled or rejected visits.',
};
const BELONGS: Record<Tab, (item: Appointment) => boolean> = {
  Upcoming: isUpcoming,
  Requested: isOpenRequest,
  Past: (item) => ['Completed', 'No-show'].includes(statusOf(item)),
  Closed: (item) => ['Cancelled', 'Rejected', 'Expired'].includes(statusOf(item)),
};
const tabOf = (item: Appointment): Tab => TABS.find((name) => BELONGS[name](item)) ?? 'Upcoming';

export default function AppointmentsPage() {
  const [params, setParams] = useSearchParams();
  const { appointments } = useApp();
  const [tab, setTab] = useState<Tab>(() => {
    const linked = appointments.find((item) => item.id === params.get('appointment'));
    return linked ? tabOf(linked) : 'Upcoming';
  });
  const [detailsId, setDetailsId] = useState<string | null>(() => params.get('appointment'));
  const visible = appointments
    .filter(BELONGS[tab])
    .sort((a, b) => (tab === 'Past' ? bySoonest(b, a) : bySoonest(a, b)));

  const onBooked = () => {
    setTab('Requested');
    if (!params.has('booking')) return;
    const next = new URLSearchParams(params);
    next.delete('booking');
    setParams(next, { replace: true, preventScrollReset: true });
  };

  return (
    // Somebody who came to book a visit sees the form first on a small screen.
    <div className={params.has('booking') ? 'visits is-booking' : 'visits'}>
      <section>
        <div className="page-head">
          <Chips
            label="Kind of appointment"
            value={tab}
            options={TABS.map((value) => ({
              value,
              count: appointments.filter(BELONGS[value]).length,
            }))}
            onChange={setTab}
          />
          <button
            type="button"
            className="page-btn is-main visits-book"
            onClick={() =>
              document
                .querySelector('.booking')
                ?.scrollIntoView({ behavior: 'smooth', block: 'start' })
            }
          >
            <Icon name="plus" /> Book a visit
          </button>
        </div>
        {visible.length ? (
          <ul className="tickets" key={tab}>
            {visible.map((appointment, index) => (
              <VisitCard
                key={appointment.id}
                appointment={appointment}
                index={index}
                open={detailsId === appointment.id}
                onToggle={() => setDetailsId(detailsId === appointment.id ? null : appointment.id)}
              />
            ))}
          </ul>
        ) : (
          <p className="page-empty" key={tab}>
            {EMPTY[tab]}
          </p>
        )}
      </section>
      <BookingPanel requested={params.get('doctor')} onBooked={onBooked} />
    </div>
  );
}
