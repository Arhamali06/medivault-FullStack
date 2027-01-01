import type { CSSProperties } from 'react';
import { formatAgo } from '../../utils/schedule';
import { Icon } from '../patient/icons/Icon';
import type { IconName } from '../patient/icons/iconNames';
import './notification-panel.css';

export interface PanelNotice {
  id: string;
  icon: IconName;
  /** Color of the icon: a type of record ('' = green). */
  kind: string;
  title?: string;
  text: string;
  createdAt: string;
  read: boolean;
}

interface NotificationPanelProps {
  /** Newest first. */
  notices: PanelNotice[];
  onOpen: (id: string) => void;
  onReadAll: () => void;
  /** Opens the page with all notifications, where there is one. */
  onViewAll?: () => void;
}

/** The box below the bell in the header of every dashboard. */
export function NotificationPanel({
  notices,
  onOpen,
  onReadAll,
  onViewAll,
}: NotificationPanelProps) {
  const shown = notices.slice(0, onViewAll ? 8 : 20);
  const unread = notices.filter((item) => !item.read).length;
  const groups = [
    { label: 'New', items: shown.filter((item) => !item.read) },
    { label: 'Earlier', items: shown.filter((item) => item.read) },
  ].filter((group) => group.items.length);

  return (
    <div className="notifications-panel bell-box">
      <div className="bell-head">
        <b>Notifications</b>
        {unread > 0 && (
          <>
            <span className="bell-count">{unread} new</span>
            <button type="button" onClick={onReadAll}>
              <Icon name="check" />
              Mark all read
            </button>
          </>
        )}
      </div>
      {groups.length ? (
        <div className="bell-list">
          {groups.map(({ label, items }) => (
            <section key={label} aria-label={label}>
              <h3>{label}</h3>
              {items.map((item) => (
                <button
                  type="button"
                  key={item.id}
                  className={item.read ? 'bell-item' : 'bell-item is-new'}
                  style={{ '--n': shown.indexOf(item) } as CSSProperties}
                  onClick={() => onOpen(item.id)}
                >
                  <span className="bell-mark" data-kind={item.kind}>
                    <Icon name={item.icon} />
                  </span>
                  <span className="bell-text">
                    {item.title && <b>{item.title}</b>}
                    <span>{item.text}</span>
                    <small>{formatAgo(item.createdAt)}</small>
                  </span>
                </button>
              ))}
            </section>
          ))}
        </div>
      ) : (
        <div className="bell-empty">
          <span className="bell-mark" data-kind="">
            <Icon name="bellp" />
          </span>
          <b>No notifications yet</b>
          <p>News about your account appears here.</p>
        </div>
      )}
      {onViewAll && (
        <button type="button" className="bell-all" onClick={onViewAll}>
          View all notifications
          <Icon name="arr" />
        </button>
      )}
    </div>
  );
}
