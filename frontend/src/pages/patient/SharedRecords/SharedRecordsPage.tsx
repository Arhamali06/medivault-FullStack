import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Icon } from '../../../components/patient/icons/Icon';
import { Chips } from '../../../components/patient/ui/Chips';
import { useApp } from '../../../context/AppStore';
import type { SharedAccess } from '../../../types/patient';
import {
  MEDICAL_HISTORY,
  isShareActive,
  isShareExpired,
  requestStatusOf,
} from '../../../utils/careStatus';
import { doctorPhoto } from '../../../utils/doctorPhoto';
import { getInitials } from '../../../utils/initials';
import { RequestCard } from './RequestCard';
import { ShareCard } from './ShareCard';
import './SharedRecordsPage.css';

type ShareTab = 'Active' | 'Revoked' | 'Expired';
type Tab = ShareTab | 'Requests';

const tabOf = (share: SharedAccess): ShareTab =>
  share.status === 'Revoked' ? 'Revoked' : isShareExpired(share) ? 'Expired' : 'Active';

const EMPTY: Record<Tab, string> = {
  Active: 'No doctor can see your records right now.',
  Requests: 'No doctor has asked you for records.',
  Revoked: 'You have not ended any access.',
  Expired: 'No access has run out.',
};
const FACES = 4;

export default function SharedRecordsPage() {
  const { shares, requests, appointments, doctors, profile, openModal } = useApp();
  const [tab, setTab] = useState<Tab>('Active');
  const [detailsId, setDetailsId] = useState<string | null>(null);
  const [params, setParams] = useSearchParams();
  const requestedId = params.get('share');
  const toRequests = params.get('tab') === 'requests';

  // A header search result links here with ?share=<id>: open that share, then tidy the address.
  useEffect(() => {
    if (!requestedId) return;
    const share = shares.find((item) => item.id === requestedId);
    if (share) {
      setTab(tabOf(share));
      setDetailsId(share.id);
    }
    setParams({}, { replace: true });
  }, [requestedId, shares, setParams]);

  // A notification about a record request links here with ?tab=requests.
  useEffect(() => {
    if (!toRequests) return;
    setTab('Requests');
    setParams({}, { replace: true });
  }, [toRequests, setParams]);

  const isWaiting = (request: (typeof requests)[number]) =>
    requestStatusOf(request, appointments) === 'Pending';
  const waiting = requests.filter(isWaiting).length;
  const sortedRequests = [...requests].sort((a, b) => Number(isWaiting(b)) - Number(isWaiting(a)));
  const current = shares.filter((share) => tabOf(share) === tab);
  const active = shares.filter(isShareActive);
  const readers = [...new Set(active.map(({ doctorId }) => doctorId))];
  const sharedRecords = new Set(
    active.flatMap((share) => share.recordIds).filter((id) => id !== MEDICAL_HISTORY),
  ).size;
  const count = (name: ShareTab) => shares.filter((share) => tabOf(share) === name).length;

  return (
    <>
      <section className="card gate">
        <div>
          <h2>
            {readers.length
              ? `${readers.length} ${readers.length === 1 ? 'doctor' : 'doctors'} can see your records`
              : 'Only you can see your records'}
          </h2>
          <p>
            {readers.length > 0 &&
              sharedRecords > 0 &&
              `${sharedRecords} ${sharedRecords === 1 ? 'record is' : 'records are'} shared. `}
            A doctor can open only what you choose, and only until you revoke the access or it
            expires. The server checks this every time a record is opened.
          </p>
          <button
            type="button"
            className="page-btn is-main"
            onClick={() => openModal({ kind: 'share' })}
          >
            <Icon name="share" /> Share records
          </button>
        </div>
        {/* You on the left, the doctors on the right, and the connection between them. */}
        <div className={readers.length ? 'gate-link' : 'gate-link is-closed'} aria-hidden="true">
          <span className="gate-you">{getInitials(profile.fullName)}</span>
          <svg viewBox="0 0 220 60" preserveAspectRatio="none">
            <path d="M0 30h220" />
            {readers.length > 0 && <path className="gate-pulse" d="M0 30h220" pathLength="100" />}
          </svg>
          <span className="gate-lock">
            <Icon name={readers.length ? 'shk' : 'lock'} />
          </span>
          <span className="gate-faces">
            {readers.slice(0, FACES).map((id) => (
              <img key={id} src={doctorPhoto(doctors.find((doctor) => doctor.id === id))} alt="" />
            ))}
            {readers.length > FACES && <span>+{readers.length - FACES}</span>}
            {!readers.length && (
              <span>
                <Icon name="steth" />
              </span>
            )}
          </span>
        </div>
      </section>

      <div className="page-head">
        <Chips<Tab>
          label="Kind of access"
          value={tab}
          options={[
            { value: 'Active', count: count('Active') },
            { value: 'Requests', count: waiting, waiting: waiting > 0 },
            { value: 'Revoked', count: count('Revoked') },
            { value: 'Expired', count: count('Expired') },
          ]}
          onChange={setTab}
        />
      </div>

      {(tab === 'Requests' ? sortedRequests : current).length ? (
        <ul className="access-grid" key={tab}>
          {tab === 'Requests'
            ? sortedRequests.map((request, index) => (
                <RequestCard key={request.id} request={request} index={index} />
              ))
            : current.map((share, index) => (
                <ShareCard
                  key={share.id}
                  share={share}
                  index={index}
                  open={detailsId === share.id}
                  onToggle={() => setDetailsId(detailsId === share.id ? null : share.id)}
                />
              ))}
        </ul>
      ) : (
        <p className="page-empty" key={tab}>
          {EMPTY[tab]}
        </p>
      )}
    </>
  );
}
