import Icon, { type IconName } from '../ui/Icon';

const ROWS: { kind: string; icon: IconName; title: string; text: string }[] = [
  { kind: 'Blood Tests', icon: 'drop', title: 'Blood tests', text: 'Explained in simple words' },
  { kind: 'Prescriptions', icon: 'file', title: 'Prescriptions', text: 'Always at hand' },
  { kind: '', icon: 'calendar', title: 'Appointments', text: 'Booked in a minute' },
];

/** What waits behind the sign-in: one small card for each kind of thing. */
export default function RecordStack() {
  return (
    <ul className="stack">
      {ROWS.map((row) => (
        <li key={row.title} data-kind={row.kind}>
          <span className="stack-icon"><Icon name={row.icon} size={24} /></span>
          <span><strong>{row.title}</strong><small>{row.text}</small></span>
          <span className="stack-tick"><Icon name="check" size={14} /></span>
        </li>
      ))}
    </ul>
  );
}
