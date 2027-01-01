import type { CSSProperties } from 'react';
import { Link } from 'react-router-dom';
import { Icon } from '../../../components/patient/icons/Icon';
import type { IconName } from '../../../components/patient/icons/iconNames';
import { useApp } from '../../../context/AppStore';
import { PATIENT_ROUTES } from '../../../routes/paths';
import type { HistoryEntry, HistoryKind } from '../../../types/clinic';
import { MEDICAL_HISTORY, isShareActive } from '../../../utils/careStatus';
import { doctorPhoto } from '../../../utils/doctorPhoto';
import { listOf } from '../../../utils/profileCompletion';
import { Timeline } from './Timeline';
import './MedicalHistoryPage.css';

const GROUPS: { kind: HistoryKind; title: string; icon: IconName; empty: string }[] = [
  {
    kind: 'allergy',
    title: 'Allergies',
    icon: 'warn',
    empty: 'Add what you react to, such as a medicine or food.',
  },
  {
    kind: 'diagnosis',
    title: 'Diagnoses',
    icon: 'steth',
    empty: 'Add an illness a doctor has found.',
  },
  {
    kind: 'current-medication',
    title: 'Medicines you take now',
    icon: 'pill',
    empty: 'Add the medicines you take, with the dose.',
  },
  {
    kind: 'past-medication',
    title: 'Medicines you took before',
    icon: 'clock',
    empty: 'Add medicines you have stopped taking.',
  },
];

export default function MedicalHistoryPage() {
  const { history, doctors, shares, openModal, removeHistoryEntry, notify } = useApp();
  const readers = shares.filter(
    (share) => isShareActive(share) && share.recordIds.includes(MEDICAL_HISTORY),
  );
  const names = [...new Set(readers.map((share) => share.doctorName))];
  const askDelete = (entry: HistoryEntry) =>
    openModal({
      kind: 'confirm',
      title: 'Delete this entry?',
      message: `"${entry.title}" will be removed from your medical history.`,
      confirmLabel: 'Delete entry',
      danger: true,
      onConfirm: async () => {
        notify((await removeHistoryEntry(entry.id)) ?? 'Entry deleted.');
      },
    });

  return (
    <>
      <section className="card readers">
        <span className="readers-faces" aria-hidden="true">
          {readers.length ? (
            readers
              .slice(0, 3)
              .map((share) => (
                <img
                  key={share.id}
                  src={doctorPhoto(doctors.find(({ id }) => id === share.doctorId))}
                  alt=""
                />
              ))
          ) : (
            <Icon name="lock" />
          )}
        </span>
        <p>
          {names.length ? (
            <>
              <b>{listOf(names)}</b> can see the allergies, diagnoses and medicines on this page.
            </>
          ) : (
            <>
              <b>Only you</b> can see this page. Share it, so your doctor knows your allergies and
              medicines.
            </>
          )}
        </p>
        {names.length > 0 && (
          <Link className="page-btn" to={PATIENT_ROUTES.shared}>
            Manage access
          </Link>
        )}
        <button
          type="button"
          className="page-btn is-main"
          disabled={!history.length}
          title={history.length ? undefined : 'Add an entry first'}
          onClick={() => openModal({ kind: 'share', selected: [MEDICAL_HISTORY] })}
        >
          <Icon name="share" /> Share
        </button>
      </section>

      <section className="history">
        {GROUPS.map((group, index) => {
          const entries = history.filter((entry) => entry.kind === group.kind);
          return (
            <div
              className="card history-group"
              key={group.kind}
              data-kind={group.kind}
              style={{ '--n': index } as CSSProperties}
            >
              <header>
                <Icon name={group.icon} />
                <h2>{group.title}</h2>
                <button
                  type="button"
                  className="page-btn small"
                  aria-label={`Add to ${group.title}`}
                  onClick={() => openModal({ kind: 'history', entry: group.kind })}
                >
                  <Icon name="plus" /> Add
                </button>
              </header>
              {entries.length ? (
                <ul>
                  {entries.map((entry) => (
                    <li key={entry.id}>
                      <div>
                        <b>{entry.title}</b>
                        {entry.detail && <p>{entry.detail}</p>}
                        {entry.verifiedBy ? (
                          <small className="is-verified">
                            <Icon name="seal" /> Verified by{' '}
                            {doctors.find((doctor) => doctor.id === entry.verifiedBy)?.name ??
                              'a doctor'}
                          </small>
                        ) : (
                          <small>Entered by you, not verified</small>
                        )}
                      </div>
                      <button
                        type="button"
                        aria-label={`Edit ${entry.title}`}
                        title="Edit"
                        onClick={() =>
                          openModal({ kind: 'history', entry: group.kind, id: entry.id })
                        }
                      >
                        <Icon name="pen" />
                      </button>
                      <button
                        type="button"
                        className="is-danger"
                        aria-label={`Delete ${entry.title}`}
                        title="Delete"
                        onClick={() => askDelete(entry)}
                      >
                        <Icon name="trash" />
                      </button>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="history-empty">{group.empty}</p>
              )}
            </div>
          );
        })}
      </section>

      <Timeline />
    </>
  );
}
