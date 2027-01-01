import { useState } from 'react';
import { useApp } from '../../../context/AppStore';
import { useSend } from '../../../hooks/useSend';
import type { HistoryKind } from '../../../types/clinic';
import { Field, FormActions, FormError } from '../../dialog/Form';
import type { IconName } from '../icons/iconNames';
import { Modal } from '../ui/Modal';

interface EntryForm {
  noun: string;
  icon: IconName;
  title: string;
  example: string;
  detail: string;
  hint: string;
}
const FORMS: Record<HistoryKind, EntryForm> = {
  diagnosis: {
    noun: 'diagnosis',
    icon: 'clip',
    example: 'Asthma',
    title: 'Diagnosis',
    detail: 'Details',
    hint: 'Diagnosed 2025',
  },
  allergy: {
    noun: 'allergy',
    icon: 'shk',
    example: 'Penicillin',
    title: 'Allergy',
    detail: 'Reaction',
    hint: 'Skin rash',
  },
  'current-medication': {
    noun: 'current medication',
    icon: 'pill',
    example: 'Metformin',
    title: 'Medication',
    detail: 'Dose and frequency',
    hint: '500 mg twice a day',
  },
  'past-medication': {
    noun: 'past medication',
    icon: 'hist',
    example: 'Amoxicillin',
    title: 'Medication',
    detail: 'Period or reason',
    hint: '2024, for an infection',
  },
};

/** Adds an entry to the medical history, or edits the one with `id`. */
export function HistoryModal({ kind, id }: { kind: HistoryKind; id?: string }) {
  const { history, saveHistoryEntry, closeModal, notify } = useApp();
  const entry = history.find((item) => item.id === id);
  const [title, setTitle] = useState(entry?.title ?? '');
  const [detail, setDetail] = useState(entry?.detail ?? '');
  const form = FORMS[kind];
  const { error, busy, submit, clearError } = useSend(async () => {
    const problem = await saveHistoryEntry({ kind, title, detail }, id);
    if (problem) return problem;
    notify(id ? 'Entry updated.' : 'Entry added.');
    closeModal();
    return null;
  });
  if (id && !entry) return null;

  return (
    <Modal
      title={`${id ? 'Edit' : 'Add'} ${form.noun}`}
      note={
        entry?.verifiedBy
          ? 'A doctor verified this entry. After your change it will be shown as entered by you.'
          : 'This entry will be shown as entered by you. Only a doctor can verify it.'
      }
      icon={form.icon}
      kind={kind}
      size="small"
      onClose={closeModal}
    >
      <form onSubmit={submit} onChange={clearError} noValidate>
        <Field label={form.title}>
          <input
            autoFocus
            maxLength={100}
            placeholder={`For example: ${form.example}`}
            value={title}
            onChange={(event) => setTitle(event.target.value)}
          />
        </Field>
        <Field label={form.detail} optional>
          <input
            maxLength={200}
            placeholder={`For example: ${form.hint}`}
            value={detail}
            onChange={(event) => setDetail(event.target.value)}
          />
        </Field>
        <FormError text={error} />
        <FormActions submit={id ? 'Save changes' : 'Add'} busy={busy} onCancel={closeModal} />
      </form>
    </Modal>
  );
}
