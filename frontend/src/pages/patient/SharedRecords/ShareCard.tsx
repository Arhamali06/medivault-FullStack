import type { CSSProperties } from 'react';
import { Icon } from '../../../components/patient/icons/Icon';
import { useApp } from '../../../context/AppStore';
import type { SharedAccess } from '../../../types/patient';
import {
  MEDICAL_HISTORY,
  describeShared,
  isShareActive,
  isShareExpired,
} from '../../../utils/careStatus';
import { dayOf } from '../../../utils/analytics';
import { showDay, todayKey } from '../../../utils/dates';
import { doctorPhoto } from '../../../utils/doctorPhoto';
import { recordIcon } from '../../../utils/recordQuestions';

const DAY = 864e5;
const daysTo = (key: string) => Math.round((Date.parse(key) - Date.parse(todayKey())) / DAY);

interface ShareCardProps {
  share: SharedAccess;
  index: number;
  open: boolean;
  onToggle: () => void;
}

/** What one doctor can see, and for how long. */
export function ShareCard({ share, index, open, onToggle }: ShareCardProps) {
  const { records, doctors, openModal, revokeShare, notify } = useApp();
  const active = isShareActive(share);
  const status =
    share.status === 'Revoked' ? 'Revoked' : isShareExpired(share) ? 'Expired' : 'Active';
  const left = daysTo(share.expiresAt);
  const total = Math.max(1, left - daysTo(dayOf(share.createdAt)));
  const listId = `share-${share.id}`;

  const askRevoke = () =>
    openModal({
      kind: 'confirm',
      title: 'Revoke record access?',
      message: `${share.doctorName} will no longer be able to view, download or summarize what you shared.`,
      confirmLabel: 'Revoke access',
      danger: true,
      onConfirm: async () => {
        notify((await revokeShare(share.id)) ?? 'Access revoked.');
      },
    });

  return (
    <li className="card access" style={{ '--n': Math.min(index, 8) } as CSSProperties}>
      <header>
        <img src={doctorPhoto(doctors.find(({ id }) => id === share.doctorId))} alt="" />
        <div>
          <h2>{share.doctorName}</h2>
          <small>{[share.specialty, share.hospital].filter(Boolean).join(', ')}</small>
        </div>
        <span className={`pill ${active ? 'p-ok' : status === 'Expired' ? 'p-wa' : 'p-er'}`}>
          {status}
        </span>
      </header>
      <p>
        {active ? 'Can see' : 'Could see'} <b>{describeShared(share.recordIds)}</b>.{' '}
        {share.permission}.
      </p>
      {active && (
        <div
          className="access-time"
          style={{ '--left': Math.min(1, Math.max(0.03, left / total)) } as CSSProperties}
          aria-hidden="true"
        />
      )}
      <small>
        Shared on {showDay(dayOf(share.createdAt))}
        {status !== 'Revoked' &&
          (active
            ? `, ends on ${showDay(share.expiresAt)} (${
                left === 0 ? 'today' : `${left} ${left === 1 ? 'day' : 'days'} left`
              })`
            : `, ended on ${showDay(share.expiresAt)}`)}
      </small>
      <div className="access-actions">
        <button
          type="button"
          className="page-btn"
          aria-expanded={open}
          aria-controls={listId}
          onClick={onToggle}
        >
          <Icon name="eye" /> {open ? 'Hide the list' : 'See what is shared'}
        </button>
        {active && (
          <button type="button" className="page-btn danger" onClick={askRevoke}>
            Revoke
          </button>
        )}
      </div>
      <div className="access-list" id={listId} data-open={open} inert={!open}>
        <ul>
          {share.recordIds.map((id) => {
            const record = records.find((item) => item.id === id);
            const history = id === MEDICAL_HISTORY;
            return (
              <li key={id} data-kind={record?.category}>
                <Icon name={history ? 'shield' : recordIcon(record?.category ?? '')} />
                <span>
                  {history
                    ? 'Medical history (diagnoses, allergies, medicines)'
                    : (record?.title ?? 'Removed record')}
                </span>
                {active && share.recordIds.length > 1 && (
                  <button
                    type="button"
                    onClick={async () =>
                      notify(
                        (await revokeShare(share.id, id)) ??
                          `${share.doctorName} can no longer open this.`,
                      )
                    }
                  >
                    Stop sharing
                  </button>
                )}
              </li>
            );
          })}
        </ul>
      </div>
    </li>
  );
}
