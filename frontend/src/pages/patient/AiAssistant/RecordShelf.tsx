import { useEffect, useRef, type CSSProperties } from 'react';
import { Link } from 'react-router-dom';
import { Icon } from '../../../components/patient/icons/Icon';
import { useApp } from '../../../context/AppStore';
import { PATIENT_ROUTES } from '../../../routes/paths';
import { ASSISTANT_PRIVACY } from '../../../services/clinic/assistant';
import type { MedicalRecord } from '../../../types/clinic';
import { showDay } from '../../../utils/dates';
import { questionAbout, recordIcon } from '../../../utils/recordQuestions';

interface Props {
  /** Newest first. */
  records: MedicalRecord[];
  reading: boolean;
  /** Ids of the records the last answer comes from; '' = the medical history. */
  used: string[];
  canAsk: boolean;
}

const WHY_NOT: Record<string, string> = {
  Processing: 'Summary is being written',
  Failed: 'Summary did not work',
  'Not Processed': 'No AI summary yet',
};

/** What the assistant can read. It lights up while it searches, and marks what the answer is from. */
export function RecordShelf({ records, reading, used, canAsk }: Props) {
  const { history, sendMessage, openModal } = useApp();
  const readable = records.filter(({ status }) => status === 'Processed').length;
  const look = (canRead: boolean, id: string) =>
    `shelf-item${canRead ? '' : ' is-off'}${used.includes(id) && !reading ? ' is-used' : ''}`;
  const list = useRef<HTMLUListElement>(null);
  const first = used.join(' ');
  useEffect(() => {
    const item = list.current?.querySelector<HTMLElement>('.is-used');
    if (!item || !list.current) return;
    const { top, bottom } = item.getBoundingClientRect();
    const box = list.current.getBoundingClientRect();
    // Only the list moves, never the page.
    if (top < box.top || bottom > box.bottom) {
      list.current.scrollTo({ top: item.offsetTop - list.current.offsetTop, behavior: 'smooth' });
    }
  }, [first]);
  const place = (index: number) => ({ '--n': Math.min(index, 12) }) as CSSProperties;

  return (
    <aside className="card shelf">
      <header>
        <h3>What I can read</h3>
        <p>
          {records.length
            ? `${readable} of your ${records.length} ${records.length === 1 ? 'record' : 'records'}. Press one to ask about it.`
            : 'Your records appear here after you upload them.'}
        </p>
      </header>
      <ul ref={list} className={reading ? 'is-reading' : undefined}>
        {history.length > 0 && (
          <li style={place(0)}>
            <button
              type="button"
              className={look(true, '')}
              disabled={!canAsk}
              onClick={() => sendMessage('Summarize my medical history')}
            >
              <span className="shelf-icon">
                <Icon name="shield" />
              </span>
              <span className="shelf-text">
                <b>Medical history</b>
                <small>
                  {history.length} {history.length === 1 ? 'entry' : 'entries'}
                </small>
              </span>
              <Icon name="check" className="shelf-used" />
            </button>
          </li>
        )}
        {records.map((record, index) => {
          const canRead = record.status === 'Processed';
          return (
            <li key={record.id} style={place(index + 1)}>
              <button
                type="button"
                className={look(canRead, record.id)}
                data-kind={record.category}
                disabled={canRead && !canAsk}
                onClick={() =>
                  canRead
                    ? sendMessage(questionAbout(record))
                    : openModal({ kind: 'record', id: record.id })
                }
              >
                <span className="shelf-icon">
                  <Icon name={recordIcon(record.category)} />
                </span>
                <span className="shelf-text">
                  <b>{record.title}</b>
                  <small>{canRead ? showDay(record.recordDate) : WHY_NOT[record.status]}</small>
                </span>
                <Icon name="check" className="shelf-used" />
              </button>
            </li>
          );
        })}
      </ul>
      {!records.length && (
        <Link className="shelf-add" to={PATIENT_ROUTES.records}>
          <Icon name="plus" /> Add a record
        </Link>
      )}
      <p className="shelf-privacy">
        <Icon name="lock" />
        <span>
          <b>This chat is not saved.</b> It is gone when you close or reload the page.{' '}
          {ASSISTANT_PRIVACY}
        </span>
      </p>
    </aside>
  );
}
