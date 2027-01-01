import { useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Icon } from '../../../components/patient/icons/Icon';
import { Chips } from '../../../components/patient/ui/Chips';
import { useDoctor } from '../../../context/DoctorStore';
import type { Availability } from '../../../types/doctor';
import { isOpenRequest, isUpcomingVisit } from '../../../utils/schedule';
import { AllAppointments } from './AllAppointments';
import { AvailabilityPanel } from './AvailabilityPanel';
import { PlannedVisits } from './PlannedVisits';
import '../../../styles/tickets.css';
import './appointments.css';

type View = 'planned' | 'all' | 'availability';

const PARAMS: Record<View, Record<string, string>> = {
  planned: {},
  all: { view: 'all' },
  availability: { tab: 'availability' },
};

export default function AppointmentsPage() {
  const [params, setParams] = useSearchParams();
  const { availability, visits, openModal } = useDoctor();
  // Kept here so unsaved schedule changes survive switching between the views.
  const [draft, setDraft] = useState<Availability>(availability);
  const [base, setBase] = useState(availability);
  if (base !== availability) {
    setBase(availability);
    setDraft(availability);
  }
  const view: View =
    params.get('tab') === 'availability'
      ? 'availability'
      : params.get('view') === 'all'
        ? 'all'
        : 'planned';
  const requests = visits.filter(isOpenRequest).length;

  return (
    <>
      <div className="page-head">
        <Chips<View>
          label="Appointments and availability"
          value={view}
          options={[
            {
              value: 'planned',
              label: 'Planned',
              count: requests + visits.filter(isUpcomingVisit).length,
              waiting: requests > 0,
            },
            { value: 'all', label: 'All', count: visits.length },
            { value: 'availability', label: 'Your hours' },
          ]}
          onChange={(next) => setParams(PARAMS[next], { preventScrollReset: true })}
        />
        <div className="head-actions">
          <button
            type="button"
            className="page-btn"
            onClick={() => openModal({ kind: 'calendar' })}
          >
            <Icon name="cal" /> Calendar
          </button>
          <button
            type="button"
            className="page-btn is-main"
            onClick={() => openModal({ kind: 'book' })}
          >
            <Icon name="plus" /> Book a visit
          </button>
        </div>
      </div>
      {view === 'planned' && <PlannedVisits />}
      {view === 'all' && <AllAppointments pendingOnly={params.get('status') === 'Requested'} />}
      {view === 'availability' && <AvailabilityPanel draft={draft} onChange={setDraft} />}
    </>
  );
}
