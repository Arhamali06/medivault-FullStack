import { useCallback, useEffect, useRef, useState, type DragEvent, type FormEvent } from 'react';
import { useApp, type UploadDraft } from '../../../context/AppStore';
import { CATEGORIES } from '../../../data/patientData';
import {
  fileProblem,
  suggestDetails,
  type SuggestedDetails,
} from '../../../services/clinic/records';
import { useSession } from '../../../services/clinic/clinicStore';
import { SUMMARY_PRIVACY } from '../../common/AiSummary';
import { showDay, todayKey } from '../../../utils/dates';
import { Icon } from '../icons/Icon';
import { Dropdown } from '../ui/Dropdown';
import { Modal } from '../ui/Modal';

type Field = keyof SuggestedDetails;
const FIELDS: Record<Field, string> = {
  title: 'title',
  category: 'category',
  recordDate: 'date',
  provider: 'hospital or lab',
};

interface Draft extends UploadDraft {
  key: number;
  /** 'off' = this file is not read, so the patient types everything. */
  reading: 'waiting' | 'done' | 'failed' | 'off';
  /** Why the file could not be read. */
  problem: string;
  /** Fields the patient typed or chose; a suggestion never replaces them. */
  own: Field[];
  /** Fields that still show what was found on the document. */
  suggested: Field[];
}
let nextKey = 1;

const toDraft = (file: File, asked?: string): Draft => ({
  key: nextKey++,
  file,
  title: file.name.replace(/\.[^.]+$/, ''),
  category: asked ?? CATEGORIES[0],
  recordDate: '',
  provider: '',
  description: '',
  reading: fileProblem(file) ? 'off' : 'waiting',
  problem: '',
  own: asked ? ['category'] : [], // the doctor asked for this kind of record
  suggested: [],
});

function withSuggestion(draft: Draft, found: SuggestedDetails): Draft {
  const suggested = (Object.keys(FIELDS) as Field[]).filter(
    (field) => found[field] && !draft.own.includes(field),
  );
  const values = Object.fromEntries(suggested.map((field) => [field, found[field]]));
  return { ...draft, ...values, suggested, reading: 'done' };
}

/** Says what the patient has to do now: wait, check or type. */
function ReadingNote({ draft }: { draft: Draft }) {
  if (draft.reading === 'off') return null;
  if (draft.reading === 'waiting') {
    return (
      <p className="read-note waiting">
        <span className="read-dot" aria-hidden="true" />
        Reading the document to fill in the details. This can take up to a minute.
      </p>
    );
  }
  if (draft.reading === 'failed' || !draft.suggested.length) {
    return (
      <p className="read-note missing">
        {draft.problem || 'No details were found on the document.'} Please enter the details
        yourself.
      </p>
    );
  }
  const missing = (Object.keys(FIELDS) as Field[]).filter(
    (field) => !draft.suggested.includes(field) && !draft.own.includes(field),
  );
  return (
    <p className="read-note found">
      <b>We filled in details from the document. Are they correct?</b> Compare them with your
      document and change anything that is wrong.
      {missing.length > 0 && ` Not found: ${missing.map((field) => FIELDS[field]).join(', ')}.`}
    </p>
  );
}

/** Every file becomes one record with its own title, category, date and description. */
export function UploadModal({
  initialFiles = [],
  answering,
}: {
  initialFiles?: File[];
  /** Opened while answering a record request: closing goes back to it. */
  answering?: { requestId: string; selected: string[] };
}) {
  const { addRecords, requests, openModal, closeModal: close, notify } = useApp();
  const request = requests.find((item) => item.id === answering?.requestId);
  const closeModal = useCallback(() => {
    if (answering) openModal({ kind: 'share', ...answering });
    else close();
  }, [answering, openModal, close]);
  const input = useRef<HTMLInputElement>(null);
  const [drafts, setDrafts] = useState<Draft[]>(() => initialFiles.map((file) => toDraft(file)));
  const [dragging, setDragging] = useState(false);
  const [errors, setErrors] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const { canSummarize } = useSession();
  const [summarize, setSummarize] = useState(true);

  // One file after the other, because the server reads one at a time. The files that were removed or
  // the window that was closed in the meantime are skipped.
  const started = useRef(new Set<number>());
  const queue = useRef<Promise<void>>(Promise.resolve());
  const present = useRef<Draft[]>([]);
  useEffect(() => {
    present.current = drafts;
    for (const { key, file, reading } of drafts) {
      if (reading !== 'waiting' || started.current.has(key)) continue;
      started.current.add(key);
      queue.current = queue.current.then(async () => {
        if (!present.current.some((draft) => draft.key === key)) return;
        const found = await suggestDetails(file);
        setDrafts((current) =>
          current.map((draft) => {
            if (draft.key !== key) return draft;
            if (found === null) return { ...draft, reading: 'off' };
            return typeof found === 'string'
              ? { ...draft, reading: 'failed', problem: found }
              : withSuggestion(draft, found);
          }),
        );
      });
    }
    return () => {
      present.current = [];
    };
  }, [drafts]);

  const add = (list: FileList | null) => {
    if (!list) return;
    const added = Array.from(list).map((file) => toDraft(file, request?.categories[0]));
    setDrafts((current) => [...current, ...added]);
    setErrors([]);
  };
  const change = (key: number, field: Field | 'description', value: string) => {
    setErrors([]);
    setDrafts((current) =>
      current.map((draft) => {
        if (draft.key !== key) return draft;
        if (field === 'description') return { ...draft, description: value };
        return {
          ...draft,
          [field]: value,
          own: [...draft.own.filter((item) => item !== field), field],
          suggested: draft.suggested.filter((item) => item !== field),
        };
      }),
    );
  };
  const hint = (draft: Draft, field: Field) =>
    draft.suggested.includes(field) && <small className="read-hint">Found on the document</small>;
  const onDrop = (event: DragEvent) => {
    event.preventDefault();
    setDragging(false);
    add(event.dataTransfer.files);
  };
  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (busy || !drafts.length) return;
    setBusy(true);
    const result = await addRecords(
      drafts.map(({ file, title, category, recordDate, provider, description }) => ({
        file,
        title,
        category,
        recordDate,
        provider,
        description,
      })),
      canSummarize && summarize,
    );
    setBusy(false);
    setErrors(result.errors);
    if (!result.added) return;
    notify(`${result.added} file${result.added === 1 ? '' : 's'} added to your records.`);
    if (!result.errors.length) closeModal();
    else
      setDrafts((current) =>
        current.filter(({ file }) =>
          result.errors.some((error) => error.startsWith(`${file.name}:`)),
        ),
      );
  };

  return (
    <Modal title="Upload medical record" onClose={closeModal}>
      <p className="m-text">
        Files are stored privately. A doctor only sees them when you share them.
      </p>
      <form onSubmit={submit} noValidate>
        <div
          className={dragging ? 'dropzone drag' : 'dropzone'}
          onDragOver={(event) => {
            event.preventDefault();
            setDragging(true);
          }}
          onDragLeave={() => setDragging(false)}
          onDrop={onDrop}
        >
          <Icon name="up" />
          <p>Drag and drop files here, or</p>
          <button type="button" className="m-btn primary" onClick={() => input.current?.click()}>
            Choose files
          </button>
          <small>PDF, JPG, PNG • Maximum 10 MB per file</small>
          <input
            ref={input}
            type="file"
            multiple
            hidden
            accept=".pdf,.jpg,.jpeg,.png"
            onChange={(event) => {
              add(event.target.files);
              event.target.value = '';
            }}
          />
        </div>
        {drafts.map((draft) => (
          <fieldset className="upload-item" key={draft.key}>
            <legend>
              {draft.file.name} <small>({(draft.file.size / 1024).toFixed(0)} KB)</small>
            </legend>
            <button
              type="button"
              className="upload-remove"
              aria-label={`Remove ${draft.file.name}`}
              onClick={() =>
                setDrafts((current) => current.filter((item) => item.key !== draft.key))
              }
            >
              <Icon name="close" />
            </button>
            <ReadingNote draft={draft} />
            <label className="m-field">
              Title (required)
              <input
                value={draft.title}
                onChange={(event) => change(draft.key, 'title', event.target.value)}
              />
              {hint(draft, 'title')}
            </label>
            <div className="m-field">
              <span>Category (required)</span>
              <Dropdown
                className="dropdown-modal"
                ariaLabel={`Category of ${draft.file.name}`}
                value={draft.category}
                options={CATEGORIES.map((item) => ({ label: item, value: item }))}
                onChange={(category) => change(draft.key, 'category', category)}
              />
              {hint(draft, 'category')}
            </div>
            <label className="m-field">
              Record date (required)
              <input
                type="date"
                max={todayKey()}
                value={draft.recordDate}
                onChange={(event) => change(draft.key, 'recordDate', event.target.value)}
              />
              {hint(draft, 'recordDate')}
              <small>The date on the document, not the day you upload it.</small>
            </label>
            <label className="m-field">
              Hospital or lab (optional)
              <input
                maxLength={200}
                value={draft.provider}
                onChange={(event) => change(draft.key, 'provider', event.target.value)}
              />
              {hint(draft, 'provider')}
            </label>
            <label className="m-field">
              Description (optional)
              <textarea
                rows={2}
                maxLength={500}
                value={draft.description}
                onChange={(event) => change(draft.key, 'description', event.target.value)}
              />
            </label>
          </fieldset>
        ))}
        {drafts.length > 0 && canSummarize && (
          <label className="summary-choice">
            <input
              type="checkbox"
              checked={summarize}
              onChange={(event) => setSummarize(event.target.checked)}
            />
            <span>
              <b>Write a summary with AI</b>
              <small>{SUMMARY_PRIVACY}</small>
            </span>
          </label>
        )}
        {drafts.length > 0 && (
          <p className="m-text">Upload date: {showDay(todayKey())} (added automatically)</p>
        )}
        {errors.length > 0 && (
          <ul className="form-errors" role="alert">
            {errors.map((error) => (
              <li key={error}>{error}</li>
            ))}
          </ul>
        )}
        <div className="m-actions">
          <button type="button" className="m-btn" onClick={closeModal}>
            Cancel
          </button>
          <button type="submit" className="m-btn primary" disabled={!drafts.length || busy}>
            {busy
              ? 'Adding...'
              : drafts.some((draft) => draft.suggested.length)
                ? 'Confirm and upload'
                : 'Upload'}
          </button>
        </div>
      </form>
    </Modal>
  );
}
