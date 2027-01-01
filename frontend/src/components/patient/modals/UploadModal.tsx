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
import { todayKey } from '../../../utils/dates';
import { Field, FormActions, Pick } from '../../dialog/Form';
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
  const { hasAi } = useSession();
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
    draft.suggested.includes(field) && <span className="read-hint">Found on the document</span>;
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
      hasAi && summarize,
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
    <Modal
      title="Upload medical record"
      note="Files are stored privately. A doctor only sees them when you share them."
      icon="up"
      size="wide"
      onClose={closeModal}
    >
      <form onSubmit={submit} noValidate>
        <div
          className={['dropzone', dragging && 'drag', drafts.length > 0 && 'is-small']
            .filter(Boolean)
            .join(' ')}
          onDragOver={(event) => {
            event.preventDefault();
            setDragging(true);
          }}
          onDragLeave={() => setDragging(false)}
          onDrop={onDrop}
        >
          <span className="dropzone-mark">
            <Icon name="up" />
          </span>
          <p>{drafts.length ? 'Add more files' : 'Drag and drop files here, or'}</p>
          <button
            type="button"
            className={drafts.length ? 'm-btn' : 'm-btn primary'}
            onClick={() => input.current?.click()}
          >
            Choose files
          </button>
          <small>PDF, JPG or PNG, up to 10 MB per file</small>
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
          <fieldset className="upload-item" key={draft.key} aria-label={draft.file.name}>
            <div className="upload-file">
              <span className="pick-mark">
                <Icon name="file" />
              </span>
              <span>
                <b>{draft.file.name}</b>
                <small>{Math.ceil(draft.file.size / 1024)} KB</small>
              </span>
              <button
                type="button"
                className="upload-remove"
                aria-label={`Remove ${draft.file.name}`}
                onClick={() =>
                  setDrafts((current) => current.filter((item) => item.key !== draft.key))
                }
              >
                <Icon name="trash" />
              </button>
            </div>
            <ReadingNote draft={draft} />
            <Field label="Title" hint={hint(draft, 'title')}>
              <input
                value={draft.title}
                onChange={(event) => change(draft.key, 'title', event.target.value)}
              />
            </Field>
            <div className="m-two">
              <Field label="Category" hint={hint(draft, 'category')} group>
                <Dropdown
                  className="dropdown-modal"
                  ariaLabel={`Category of ${draft.file.name}`}
                  value={draft.category}
                  options={CATEGORIES.map((item) => ({ label: item, value: item }))}
                  onChange={(category) => change(draft.key, 'category', category)}
                />
              </Field>
              <Field
                label="Date on the document"
                hint={hint(draft, 'recordDate') || 'Not the day you upload it.'}
              >
                <input
                  type="date"
                  max={todayKey()}
                  value={draft.recordDate}
                  onChange={(event) => change(draft.key, 'recordDate', event.target.value)}
                />
              </Field>
            </div>
            <Field label="Hospital or lab" optional hint={hint(draft, 'provider')}>
              <input
                maxLength={200}
                value={draft.provider}
                onChange={(event) => change(draft.key, 'provider', event.target.value)}
              />
            </Field>
            <Field label="Description" optional>
              <textarea
                rows={2}
                maxLength={500}
                value={draft.description}
                onChange={(event) => change(draft.key, 'description', event.target.value)}
              />
            </Field>
          </fieldset>
        ))}
        {drafts.length > 0 && hasAi && (
          <div className="picks is-one">
            <Pick
              icon="spark"
              title="Write a summary with AI"
              text={SUMMARY_PRIVACY}
              checked={summarize}
              onChange={setSummarize}
            />
          </div>
        )}
        {errors.length > 0 && (
          <ul className="form-errors" role="alert">
            {errors.map((error) => (
              <li key={error}>{error}</li>
            ))}
          </ul>
        )}
        <FormActions
          submit={
            busy
              ? 'Adding...'
              : drafts.some((draft) => draft.suggested.length)
                ? 'Confirm and upload'
                : 'Upload'
          }
          busy={busy}
          disabled={!drafts.length}
          onCancel={closeModal}
        />
      </form>
    </Modal>
  );
}
