import { useState, type CSSProperties } from 'react';
import { Pagination, paginate } from '../../../components/doctor/ui/Pagination';
import { Icon } from '../../../components/patient/icons/Icon';
import type { IconName } from '../../../components/patient/icons/iconNames';
import { Chips } from '../../../components/patient/ui/Chips';
import { useAdmin } from '../../../context/AdminStore';
import { useAdminActions } from '../../../hooks/useAdminActions';
import { clearAdminNotices, markAdminNotices } from '../../../services/clinic/admin';
import type { AdminTopic } from '../../../types/clinic';
import { formatAgo } from '../../../utils/schedule';

const LOOK: Record<AdminTopic, { icon: IconName; tone: string; action: string }> = {
  verification: { icon: 'shk', tone: 'o', action: 'Open application' },
  user: { icon: 'user', tone: 'b', action: 'View user' },
  security: { icon: 'lock', tone: 'r', action: 'View activity' },
  platform: { icon: 'info', tone: 'g', action: 'Open Overview' },
};
const PAGE_SIZE = 8;
type View = 'all' | 'unread' | 'read';

export default function NotificationsPage() {
  const { notices, openModal, notify } = useAdmin();
  const { openNotice } = useAdminActions();
  const [view, setView] = useState<View>('all');
  const [page, setPage] = useState(1);
  const unread = notices.filter((item) => !item.read);
  const read = notices.filter((item) => item.read);
  const shown = { all: notices, unread, read }[view];
  const { current, rows } = paginate(shown, page, PAGE_SIZE);

  const clearRead = () =>
    openModal({
      kind: 'confirm',
      title: 'Clear read notifications?',
      message: `${read.length} read notification${read.length === 1 ? ' is' : 's are'} removed. The events stay in Activity.`,
      confirmLabel: 'Clear',
      danger: true,
      onConfirm: async () => {
        const problem = await clearAdminNotices(read.map((item) => item.id));
        notify(problem ?? 'Read notifications were cleared.');
      },
    });

  return (
    <>
      <div className="page-head">
        <Chips<View>
          label="Notifications"
          value={view}
          onChange={(next) => {
            setView(next);
            setPage(1);
          }}
          options={[
            { value: 'all', label: 'All', count: notices.length },
            { value: 'unread', label: 'New', count: unread.length, waiting: unread.length > 0 },
            { value: 'read', label: 'Read', count: read.length },
          ]}
        />
        <div className="head-actions">
          <button
            type="button"
            className="page-btn"
            disabled={!unread.length}
            onClick={async () => {
              notify((await markAdminNotices(true)) ?? 'All notifications were marked as read.');
            }}
          >
            <Icon name="check" /> Mark all as read
          </button>
          <button
            type="button"
            className="page-btn danger"
            disabled={!read.length}
            onClick={clearRead}
          >
            <Icon name="trash" /> Clear read
          </button>
        </div>
      </div>
      {rows.length ? (
        <section className="card panel">
          <ul className="notices" key={`${view} ${current}`}>
            {rows.map((item, index) => {
              const { icon, tone, action } = LOOK[item.topic];
              return (
                <li
                  key={item.id}
                  className={item.read ? undefined : 'is-new'}
                  style={{ '--n': index } as CSSProperties}
                >
                  <span className={`ic a-ic ${tone}`}>
                    <Icon name={icon} />
                  </span>
                  <div>
                    <b>{item.title}</b>
                    <p>{item.text}</p>
                    <small>{formatAgo(item.createdAt)}</small>
                  </div>
                  <div className="notice-actions">
                    <button
                      type="button"
                      className="page-btn small"
                      onClick={() => openNotice(item)}
                    >
                      {action}
                    </button>
                    <button
                      type="button"
                      className="round"
                      aria-label={`Mark as ${item.read ? 'unread' : 'read'}: ${item.title}`}
                      title={item.read ? 'Mark as unread' : 'Mark as read'}
                      onClick={() => void markAdminNotices(!item.read, item.id)}
                    >
                      <Icon name={item.read ? 'mail' : 'check'} />
                    </button>
                    <button
                      type="button"
                      className="round is-no"
                      aria-label={`Clear notification: ${item.title}`}
                      title="Clear"
                      onClick={async () => {
                        notify((await clearAdminNotices([item.id])) ?? 'Notification cleared.');
                      }}
                    >
                      <Icon name="close" />
                    </button>
                  </div>
                </li>
              );
            })}
          </ul>
          <Pagination
            page={current}
            pageSize={PAGE_SIZE}
            total={shown.length}
            noun="notifications"
            onChange={setPage}
          />
        </section>
      ) : (
        <p className="page-empty">
          {view === 'unread' ? 'You have read everything.' : 'No notifications here.'}
        </p>
      )}
    </>
  );
}
