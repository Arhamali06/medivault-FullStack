import type { ReactNode } from 'react';
import Icon, { type IconName } from './ui/Icon';

interface StatusPanelProps { icon: IconName; title: string; children: ReactNode; actions?: ReactNode; celebrate?: boolean }

/** Confirmation used for success and waiting states instead of a form. */
export default function StatusPanel({ icon, title, children, actions, celebrate }: StatusPanelProps) {
  return (
    <div className="status" role="status">
      <span className={`status__icon${icon === 'alert' ? ' is-alert' : ''}`}>
        <Icon name={icon} size={38} />
        {celebrate && <span className="burst" aria-hidden="true">{Array.from({ length: 16 }, (_, i) => <i key={i} />)}</span>}
      </span>
      <h1 className="status__title">{title}</h1>
      <div className="status__body">{children}</div>
      {actions && <div className="status__actions">{actions}</div>}
    </div>
  );
}
