import type { CSSProperties, ReactNode } from 'react';
import { useApp } from '../../../context/AppStore';
import { STATUS_CLASS } from '../../../data/patientData';
import type { MedicalRecord } from '../../../types/clinic';
import { showDay } from '../../../utils/dates';
import { recordIcon } from '../../../utils/recordQuestions';
import { Icon } from '../icons/Icon';

/** Sheets come in one after the other, but nobody waits for the twentieth. */
const order = (index: number) => ({ '--n': Math.min(index, 8) }) as CSSProperties;

interface RecordSheetProps {
  record: MedicalRecord;
  index: number;
  /** Buttons at the bottom of the sheet. */
  children?: ReactNode;
}

/** A medical record as a sheet of paper. Pressing it opens the record. */
export function RecordSheet({ record, index, children }: RecordSheetProps) {
  const { openModal } = useApp();
  return (
    <li style={order(index)}>
      <article className="sheet" data-kind={record.category}>
        <span className="sheet-top">
          <Icon name={recordIcon(record.category)} />
          <small>{showDay(record.recordDate)}</small>
        </span>
        <button
          type="button"
          className="sheet-open"
          onClick={() => openModal({ kind: 'record', id: record.id })}
        >
          {record.title}
        </button>
        <small>{record.provider}</small>
        {record.status === 'Processed' ? (
          <p>{record.summary}</p>
        ) : (
          <span className={`pill ${STATUS_CLASS[record.status]}`}>{record.status}</span>
        )}
        {record.status === 'Processing' && (
          <span className="sheet-writing" aria-hidden="true">
            <i />
            <i />
          </span>
        )}
        {children && <div className="sheet-actions">{children}</div>}
      </article>
    </li>
  );
}

/** The empty sheet that adds a record. */
export function AddSheet({ index, title, text }: { index: number; title: string; text: string }) {
  const { openModal } = useApp();
  return (
    <li style={order(index)}>
      <button
        type="button"
        className="sheet sheet-add"
        onClick={() => openModal({ kind: 'upload' })}
      >
        <Icon name="plus" />
        <b>{title}</b>
        <small>{text}</small>
      </button>
    </li>
  );
}
