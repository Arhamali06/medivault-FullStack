import type { PatientStatus, Visit } from '../../../types/doctor';
import { statusOf } from '../../../utils/schedule';
import { Icon } from '../../patient/icons/Icon';

const PATIENT_TONES: Record<PatientStatus, string> = {
  Active: 'ok',
  'Follow-up': 'wa',
  Inactive: 'off',
};
export const PatientStatusTag = ({ status }: { status: PatientStatus }) => (
  <span className={`d-tag dot ${PATIENT_TONES[status]}`}>{status}</span>
);

const VISIT_TONES: Record<ReturnType<typeof statusOf>, string> = {
  Requested: 'wa dot',
  Confirmed: 'ok',
  Completed: 'info',
  Cancelled: 'er',
  Rejected: 'er',
  'No-show': 'off',
  Expired: 'off',
};
export function VisitStatusTag({ visit }: { visit: Visit }) {
  const status = statusOf(visit);
  return (
    <span className={`d-tag ${VISIT_TONES[status]}`}>
      {status === 'Confirmed' && <Icon name="okc" />}
      {status}
    </span>
  );
}

export function Switch(props: {
  label: string;
  checked: boolean;
  onChange: (on: boolean) => void;
}) {
  return (
    <button
      type="button"
      role="switch"
      className="d-switch"
      aria-label={props.label}
      aria-checked={props.checked}
      onClick={() => props.onChange(!props.checked)}
    />
  );
}
