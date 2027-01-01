import { useState } from 'react';
import { useAdmin } from '../../../context/AdminStore';
import { useSend } from '../../../hooks/useSend';
import { useAdminActions } from '../../../hooks/useAdminActions';
import { editUser } from '../../../services/clinic/admin';
import { INACTIVE_AFTER_DAYS } from '../../../services/clinic/adminView';
import { showMoment } from '../../../utils/dates';
import { ageOf, formatDay } from '../../../utils/schedule';
import * as rule from '../../../utils/validation/rules';
import { Field, FormActions, FormError } from '../../dialog/Form';
import { Icon } from '../../patient/icons/Icon';
import { Modal } from '../../patient/ui/Modal';
import { VerificationBadge } from '../../patient/ui/VerificationBadge';
import { AccountTag, AuditList, Facts, RoleTag, UserAvatar } from '../ui/Bits';

export function UserModal({ id }: { id: string }) {
  const { userById, visits, openModal, closeModal } = useAdmin();
  const { changeStatus } = useAdminActions();
  const user = userById(id);
  if (!user) return null;
  const isDoctor = user.role === 'Doctor';
  const booked = visits.filter((visit) => visit.patientId === id || visit.doctorId === id).length;
  return (
    <Modal
      title={`${user.role} details`}
      icon={isDoctor ? 'steth' : 'user'}
      size="wide"
      onClose={closeModal}
    >
      <div className="d-person">
        <UserAvatar user={user} size={72} />
        <div>
          <b>{user.name}</b>
          <small>{isDoctor ? `${user.specialty}, ${user.hospital}` : `PID: ${user.pid}`}</small>
          <p className="d-chips a-tags">
            <RoleTag role={user.role} />
            <AccountTag status={user.status} />
            {isDoctor && <VerificationBadge status={user.verification} />}
          </p>
        </div>
      </div>
      <Facts
        facts={[
          ['Email', user.email],
          ['Phone', user.phone],
          ['Address', user.address],
          ...(isDoctor
            ? ([
                ['Qualifications', user.qualifications],
                ['Experience', `${user.experience} years`],
                ['License number', user.licenseNumber],
              ] as [string, string][])
            : ([
                ['Gender', user.gender],
                [
                  'Date of birth',
                  user.dateOfBirth && `${formatDay(user.dateOfBirth)} (${ageOf(user.dateOfBirth)})`,
                ],
              ] as [string, string][])),
          ['Registered', showMoment(user.registeredAt)],
          ['Last login', user.lastLoginAt ? showMoment(user.lastLoginAt) : 'Never'],
          ['Appointments', String(booked)],
        ]}
      />
      {user.status === 'Inactive' && (
        <p className="d-note a-gap">
          <Icon name="info" />
          Inactive means that nobody signed in for {INACTIVE_AFTER_DAYS} days. The account becomes
          active again with the next login.
        </p>
      )}
      {!isDoctor && (
        <p className="d-note a-gap">
          <Icon name="lock" />
          Medical records, prescriptions, diagnoses and allergies are private and not available to
          administrators.
        </p>
      )}
      <div className="m-actions d-wrap">
        {isDoctor && (
          <button type="button" className="m-btn" onClick={() => openModal({ kind: 'review', id })}>
            Credentials
          </button>
        )}
        <button
          type="button"
          className="m-btn"
          onClick={() => openModal({ kind: 'user-activity', id })}
        >
          Activity
        </button>
        <button
          type="button"
          className="m-btn"
          onClick={() => openModal({ kind: 'edit-user', id })}
        >
          Edit
        </button>
        <button
          type="button"
          className={user.status === 'Suspended' ? 'm-btn primary' : 'm-btn is-red'}
          onClick={() => changeStatus([user], user.status === 'Suspended' ? 'Active' : 'Suspended')}
        >
          {user.status === 'Suspended' ? 'Reactivate' : 'Suspend'}
        </button>
      </div>
    </Modal>
  );
}

export function UserActivityModal({ id }: { id: string }) {
  const { userById, audit, openModal, closeModal } = useAdmin();
  const user = userById(id);
  if (!user) return null;
  const entries = audit.filter((entry) => entry.actorId === id || entry.userId === id);
  return (
    <Modal
      title={`Activity of ${user.name}`}
      note="Newest first. Medical details are never listed here."
      icon="pulse"
      onClose={closeModal}
    >
      <AuditList entries={entries.slice(0, 50)} />
      {entries.length > 50 && (
        <p className="d-note a-gap">
          The newest 50 of {entries.length} activities. Search for the name in System Activity to
          see all of them.
        </p>
      )}
      <div className="m-actions">
        <button type="button" className="m-btn" onClick={() => openModal({ kind: 'user', id })}>
          View details
        </button>
        <button type="button" className="m-btn primary" onClick={closeModal}>
          Close
        </button>
      </div>
    </Modal>
  );
}

/** Name and contact details of a patient or doctor. */
export function EditUserModal({ id }: { id: string }) {
  const { userById, closeModal, notify } = useAdmin();
  const user = userById(id);
  const [form, setForm] = useState({
    name: user?.name ?? '',
    email: user?.email ?? '',
    phone: user?.phone ?? '',
    address: user?.address ?? '',
  });
  const { error, busy, submit, clearError } = useSend(async () => {
    const problem = await editUser(id, form);
    if (problem) return problem;
    closeModal();
    notify(`The details of ${form.name.trim()} were saved.`);
    return null;
  });
  if (!user) return null;
  const input = (key: keyof typeof form, label: string, type = 'text', hint = '') => (
    <Field label={label} hint={hint}>
      <input
        type={type}
        value={key === 'phone' ? rule.formatPhone(form.phone) : form[key]}
        maxLength={120}
        onChange={({ target: { value } }) =>
          setForm({ ...form, [key]: key === 'phone' ? rule.formatPhone(value) : value })
        }
      />
    </Field>
  );
  return (
    <Modal
      title={`Edit ${user.role.toLowerCase()}`}
      note={`Name and contact details of ${user.name}.`}
      icon="pen"
      onClose={closeModal}
    >
      <form onSubmit={submit} onChange={clearError} noValidate>
        {input('name', 'Full name')}
        {input('email', 'Email address', 'email', 'A new address is also the one to sign in with.')}
        {input('phone', 'Phone number', 'tel')}
        {input('address', 'Address')}
        <FormError text={error} />
        <FormActions submit="Save changes" busy={busy} onCancel={closeModal} />
      </form>
    </Modal>
  );
}
