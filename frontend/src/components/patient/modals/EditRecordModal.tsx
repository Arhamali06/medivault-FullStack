import { useState } from 'react';
import { useApp } from '../../../context/AppStore';
import { CATEGORIES } from '../../../data/patientData';
import { useSend } from '../../../hooks/useSend';
import { showMoment, todayKey } from '../../../utils/dates';
import { recordIcon } from '../../../utils/recordQuestions';
import { Field, FormActions, FormError, Pick } from '../../dialog/Form';
import { Modal } from '../ui/Modal';

const MAX_DESCRIPTION = 500;

export function EditRecordModal({ id }: { id: string }) {
  const { records, updateRecord, openModal, closeModal, notify } = useApp();
  const record = records.find((item) => item.id === id);
  const [title, setTitle] = useState(record?.title ?? '');
  const [provider, setProvider] = useState(record?.provider ?? '');
  const [date, setDate] = useState(record?.recordDate ?? '');
  const [category, setCategory] = useState(record?.category ?? CATEGORIES[0]);
  const [description, setDescription] = useState(record?.description ?? '');
  const backToRecord = () => openModal({ kind: 'record', id });
  const { error, busy, submit, clearError } = useSend(async () => {
    if (!provider.trim()) return 'Enter a hospital or provider.';
    const problem = await updateRecord(id, {
      title,
      provider,
      category,
      recordDate: date,
      description,
    });
    if (problem) return problem;
    notify('Record updated.');
    backToRecord();
    return null;
  });
  if (!record) return null;

  return (
    <Modal
      title="Edit medical record"
      note={`Uploaded ${showMoment(record.uploadedAt)}. The file itself does not change.`}
      icon="pen"
      onClose={closeModal}
    >
      <form onSubmit={submit} onChange={clearError} noValidate>
        <Field label="Title">
          <input value={title} onChange={(event) => setTitle(event.target.value)} />
        </Field>
        <div className="m-two">
          <Field label="Hospital or provider">
            <input value={provider} onChange={(event) => setProvider(event.target.value)} />
          </Field>
          <Field label="Record date">
            <input
              type="date"
              max={todayKey()}
              value={date}
              onChange={(event) => setDate(event.target.value)}
            />
          </Field>
        </div>
        <Field label="Category" group>
          <div className="picks">
            {CATEGORIES.map((item) => (
              <Pick
                key={item}
                type="radio"
                name="category"
                icon={recordIcon(item)}
                kind={item}
                title={item}
                checked={category === item}
                onChange={() => setCategory(item)}
              />
            ))}
          </div>
        </Field>
        <Field label="Description" optional count={[description.length, MAX_DESCRIPTION]}>
          <textarea
            rows={3}
            maxLength={MAX_DESCRIPTION}
            value={description}
            onChange={(event) => setDescription(event.target.value)}
          />
        </Field>
        <FormError text={error} />
        <FormActions submit="Save changes" busy={busy} onCancel={backToRecord} />
      </form>
    </Modal>
  );
}
