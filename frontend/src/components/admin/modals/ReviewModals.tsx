import { useEffect, useState } from 'react';
import { CHECKS, DOCUMENTS, missingDocuments } from '../../../config/doctorDocuments';
import { useAdmin } from '../../../context/AdminStore';
import {
  MAX_REJECTION_REASON,
  approvalProblem,
  approveDoctor,
  isLicenseExpired,
  loadApplicationFile,
  rejectDoctor,
  reopenApplication,
  requestChanges,
  setCheck,
  startReview,
} from '../../../services/clinic/admin';
import { useSend } from '../../../hooks/useSend';
import { useStoredFile } from '../../../hooks/useStoredFile';
import { applicationStatusOf } from '../../../services/clinic/adminView';
import type { AdminDoctor } from '../../../types/admin';
import type { DocumentKind } from '../../../types/clinic';
import { showDay, showMoment } from '../../../utils/dates';
import { Field, FormActions, FormError, Pick } from '../../dialog/Form';
import { Icon } from '../../patient/icons/Icon';
import type { IconName } from '../../patient/icons/iconNames';
import { Modal } from '../../patient/ui/Modal';
import { AccountTag, ApplicationTag, Facts, UserAvatar } from '../ui/Bits';

const DOCUMENT_ICONS: Record<DocumentKind, IconName> = {
  'CNIC front': 'person',
  'CNIC back': 'person',
  'Medical license': 'seal',
  'Degree certificate': 'bkm',
  'Specialization certificate': 'steth',
  'Experience letter': 'bld',
};

const useApplicant = (id: string): AdminDoctor | undefined =>
  useAdmin().doctors.find((doctor) => doctor.id === id);

/** The application of a doctor with everything needed to decide about it. */
export function ReviewModal({ id }: { id: string }) {
  const { openModal, closeModal, notify } = useAdmin();
  const doctor = useApplicant(id);
  useEffect(() => void startReview(id), [id]);
  if (!doctor) return null;
  const { application, verification } = doctor;
  const { details } = application;
  const missing = missingDocuments(doctor.specialty, application);
  const problem = approvalProblem(doctor, application);

  const approve = () =>
    openModal({
      kind: 'confirm',
      title: `Approve ${doctor.name}?`,
      message: 'The doctor becomes verified, and patients can find and book them.',
      confirmLabel: 'Approve',
      onConfirm: async () => notify((await approveDoctor(id)) ?? `${doctor.name} is now verified.`),
    });

  return (
    <Modal
      title="Doctor application"
      note="Compare the details with the documents before you decide."
      icon="shield"
      size="wide"
      onClose={closeModal}
    >
      <div className="d-person">
        <UserAvatar user={doctor} size={72} />
        <div>
          <b>{doctor.name}</b>
          <small>{doctor.email}</small>
          <p className="d-chips a-tags">
            <ApplicationTag status={applicationStatusOf(doctor)} />
            {doctor.status === 'Suspended' && <AccountTag status={doctor.status} />}
          </p>
        </div>
      </div>
      <Facts
        facts={[
          ['CNIC number', details.cnic],
          ['Date of birth', details.dateOfBirth && showDay(details.dateOfBirth)],
          ['Gender', details.gender],
          ['Phone', doctor.phone],
          ['Address', doctor.address],
          ['PMDC number', doctor.licenseNumber],
          [
            'License expiry',
            details.licenseExpiry &&
              `${showDay(details.licenseExpiry)}${isLicenseExpired(application) ? ' (expired)' : ''}`,
          ],
          ['Specialization', doctor.specialty],
          ['Qualifications', doctor.qualifications],
          ['Medical college', details.college && `${details.college}, ${details.graduationYear}`],
          ['Experience', `${doctor.experience} years`],
          ['Hospital', doctor.hospital],
          ...(doctor.about ? ([['About', doctor.about]] as [string, string][]) : []),
          ['Submitted', showMoment(application.submittedAt)],
          ...(application.updatedAt
            ? ([['New documents', showMoment(application.updatedAt)]] as [string, string][])
            : []),
          ...(application.reviewedAt
            ? ([['Reviewed', showMoment(application.reviewedAt)]] as [string, string][])
            : []),
          ...(verification === 'Rejected'
            ? ([['Rejection reason', application.reason]] as [string, string][])
            : []),
        ]}
      />
      {verification === 'Pending' && application.stage === 'Changes Requested' && (
        <p className="d-note a-gap">
          <Icon name="hg" />
          <span>
            Waiting for the doctor to send: {application.requested.join(', ')}. Your message: “
            {application.reason}”
          </span>
        </p>
      )}
      <h3 className="a-sub">Submitted documents</h3>
      <ul className="a-docs">
        {application.documents.map((item, index) => (
          <li key={item.kind}>
            <span className="pick-mark">
              <Icon name={DOCUMENT_ICONS[item.kind]} />
            </span>
            <span>
              <b>{item.kind}</b>
              <small>{item.fileName}</small>
            </span>
            <button
              type="button"
              className="m-btn small"
              aria-label={`View ${item.kind.toLowerCase()}`}
              onClick={() => openModal({ kind: 'document', id, index })}
            >
              <Icon name="eye" /> View
            </button>
          </li>
        ))}
        {missing.map((kind) => (
          <li key={kind} className="missing">
            <span className="pick-mark">
              <Icon name="warn" />
            </span>
            <span>
              <b>{kind}</b>
              <small>Not submitted</small>
            </span>
          </li>
        ))}
      </ul>
      {verification === 'Pending' && (
        <>
          <h3 className="a-sub">
            Checklist
            <small>
              {application.checks.length} of {CHECKS.length} confirmed
            </small>
          </h3>
          <div className="picks is-one" role="group" aria-label="Checklist">
            {CHECKS.map((check) => (
              <Pick
                key={check.id}
                title={check.text}
                checked={application.checks.includes(check.id)}
                onChange={(checked) =>
                  void setCheck(id, check.id, checked).then((failed) => failed && notify(failed))
                }
              />
            ))}
          </div>
          <p className="a-hint" id="approve-hint">
            {problem ?? 'Everything is confirmed. You can approve this doctor.'}{' '}
            <a href="https://pmdc.pk" target="_blank" rel="noreferrer">
              Open the PMDC website
            </a>
          </p>
        </>
      )}
      <div className="m-actions d-wrap">
        {verification === 'Pending' && (
          <>
            <button
              type="button"
              className="m-btn is-red"
              onClick={() => openModal({ kind: 'reject', id })}
            >
              Reject
            </button>
            <button
              type="button"
              className="m-btn"
              onClick={() => openModal({ kind: 'changes', id })}
            >
              Ask for changes
            </button>
            <button
              type="button"
              className="m-btn primary"
              disabled={problem !== null}
              aria-describedby="approve-hint"
              onClick={approve}
            >
              Approve
            </button>
          </>
        )}
        {verification === 'Rejected' && (
          <button
            type="button"
            className="m-btn primary"
            onClick={async () =>
              notify((await reopenApplication(id)) ?? 'The application is under review again.')
            }
          >
            Review again
          </button>
        )}
        {verification === 'Verified' && (
          <>
            <button type="button" className="m-btn" onClick={() => openModal({ kind: 'user', id })}>
              Account details
            </button>
            <button type="button" className="m-btn primary" onClick={closeModal}>
              Close
            </button>
          </>
        )}
      </div>
    </Modal>
  );
}

export function RejectModal({ id }: { id: string }) {
  const { openModal, closeModal, notify } = useAdmin();
  const doctor = useApplicant(id);
  const [reason, setReason] = useState('');
  const { error, busy, submit, clearError } = useSend(async () => {
    const problem = await rejectDoctor(id, reason);
    if (problem) return problem;
    closeModal();
    notify(`The application of ${doctor?.name} was rejected.`);
    return null;
  });
  if (!doctor) return null;
  return (
    <Modal
      title={`Reject ${doctor.name}?`}
      note="The doctor stays hidden from patients and cannot sign in. You can review the application again later."
      icon="ban"
      kind="Blood Tests"
      onClose={closeModal}
    >
      <form onSubmit={submit} onChange={clearError} noValidate>
        <Field label="Reason for the rejection" count={[reason.length, MAX_REJECTION_REASON]}>
          <textarea
            rows={4}
            autoFocus
            maxLength={MAX_REJECTION_REASON}
            aria-invalid={Boolean(error)}
            placeholder="For example: the license could not be verified."
            value={reason}
            onChange={(event) => setReason(event.target.value)}
          />
        </Field>
        <FormError text={error} />
        <FormActions
          submit="Reject application"
          danger
          busy={busy}
          cancel="Back"
          onCancel={() => openModal({ kind: 'review', id })}
        />
      </form>
    </Modal>
  );
}

/** Sends the application back: the doctor signs in and hands in the chosen documents again. */
export function ChangesModal({ id }: { id: string }) {
  const { openModal, closeModal, notify } = useAdmin();
  const doctor = useApplicant(id);
  const [kinds, setKinds] = useState<DocumentKind[]>(() =>
    doctor
      ? [
          ...new Set([
            ...doctor.application.requested,
            ...missingDocuments(doctor.specialty, doctor.application),
          ]),
        ]
      : [],
  );
  const [message, setMessage] = useState(
    doctor?.application.stage === 'Changes Requested' ? doctor.application.reason : '',
  );
  const { error, busy, submit, clearError } = useSend(async () => {
    const problem = await requestChanges(id, kinds, message);
    if (problem) return problem;
    closeModal();
    notify(`${doctor?.name} will see your request when signing in.`);
    return null;
  });
  if (!doctor) return null;
  return (
    <Modal
      title="Ask for changes"
      note={`${doctor.name} sees your message when signing in and can send these documents again.`}
      icon="pen"
      onClose={closeModal}
    >
      <form onSubmit={submit} onChange={clearError} noValidate>
        <Field
          label="What should be sent again?"
          hint="With the CNIC front or the license, the numbers can be corrected too."
          group
        >
          <div className="picks">
            {DOCUMENTS.map(({ kind }) => (
              <Pick
                key={kind}
                icon={DOCUMENT_ICONS[kind]}
                title={kind}
                checked={kinds.includes(kind)}
                onChange={(checked) => {
                  const others = kinds.filter((item) => item !== kind);
                  setKinds(checked ? [...others, kind] : others);
                }}
              />
            ))}
          </div>
        </Field>
        <Field label="Message to the doctor" count={[message.length, MAX_REJECTION_REASON]}>
          <textarea
            rows={3}
            maxLength={MAX_REJECTION_REASON}
            aria-invalid={Boolean(error)}
            placeholder="For example: the photo of your license is blurry."
            value={message}
            onChange={(event) => setMessage(event.target.value)}
          />
        </Field>
        <FormError text={error} />
        <FormActions
          submit="Send request"
          busy={busy}
          cancel="Back"
          onCancel={() => openModal({ kind: 'review', id })}
        />
      </form>
    </Modal>
  );
}

/** What the doctor typed in, to compare with the document. */
function typedDetails(doctor: AdminDoctor, kind: DocumentKind): [string, string][] {
  const { details } = doctor.application;
  switch (kind) {
    case 'CNIC front':
    case 'CNIC back':
      return [
        ['CNIC number', details.cnic],
        ['Date of birth', details.dateOfBirth && showDay(details.dateOfBirth)],
      ];
    case 'Medical license':
      return [
        ['PMDC number', doctor.licenseNumber],
        ['Valid until', details.licenseExpiry && showDay(details.licenseExpiry)],
      ];
    case 'Degree certificate':
      return [
        ['Medical college', details.college],
        ['Graduated', details.graduationYear],
      ];
    case 'Specialization certificate':
      return [
        ['Specialization', doctor.specialty],
        ['Qualifications', doctor.qualifications],
      ];
    case 'Experience letter':
      return [
        ['Hospital', doctor.hospital],
        ['Experience', `${doctor.experience} years`],
      ];
  }
}

/** The document next to the typed details. Sample applications have no file, so a card stands in. */
export function DocumentModal({ id, index }: { id: string; index: number }) {
  const { openModal, closeModal } = useAdmin();
  const doctor = useApplicant(id);
  const item = doctor?.application.documents[index];
  const { status, url } = useStoredFile(
    item && { id: item.fileId, uploaded: item.fileId !== '' },
    loadApplicationFile,
  );
  if (!doctor || !item) return null;
  const facts: [string, string][] = [['Name', doctor.name], ...typedDetails(doctor, item.kind)];
  const isPdf = /\.pdf$/i.test(item.fileName);
  return (
    <Modal
      title={item.kind}
      note="Compare the document with what the doctor typed in."
      icon={DOCUMENT_ICONS[item.kind]}
      size="wide"
      onClose={closeModal}
    >
      <Facts facts={facts} />
      <div className="a-gap">
        {!item.fileId ? (
          <div className="a-paper">
            <Icon name={item.kind.startsWith('CNIC') ? 'person' : 'seal'} />
            <h3>{item.kind}</h3>
            <b>{doctor.name}</b>
            <small>{item.fileName}</small>
            <s aria-hidden="true">SAMPLE</s>
          </div>
        ) : url && isPdf ? (
          <iframe className="record-preview" title={item.kind} src={url} />
        ) : url ? (
          <img className="record-image-preview" src={url} alt={item.kind} />
        ) : (
          <p className="preview-unavailable">
            {status === 'loading'
              ? 'Loading the document...'
              : 'This file could not be loaded. Try again, or ask the doctor to send it again.'}
          </p>
        )}
      </div>
      <div className="m-actions d-wrap">
        {url && (
          <a className="m-btn" href={url} target="_blank" rel="noreferrer">
            Open full size
          </a>
        )}
        <button
          type="button"
          className="m-btn primary"
          onClick={() => openModal({ kind: 'review', id })}
        >
          Back to the application
        </button>
      </div>
    </Modal>
  );
}
