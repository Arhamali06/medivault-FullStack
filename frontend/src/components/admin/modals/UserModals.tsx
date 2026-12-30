import { useState, type FormEvent } from 'react';
import { useAdmin } from '../../../context/AdminStore';
import { useAdminActions } from '../../../hooks/useAdminActions';
import { editUser } from '../../../services/clinic/admin';
import { INACTIVE_AFTER_DAYS } from '../../../services/clinic/adminView';
import { showMoment } from '../../../utils/dates';
import { ageOf, formatDay } from '../../../utils/schedule';
import * as rule from '../../../utils/validation/rules';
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
    <Modal title={`${user.role} details`} onClose={closeModal}>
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
          Inactive means that nobody signed in for {INACTIVE_AFTER_DAYS} days. The account becomes
          active again with the next login.
        </p>
      )}
      {!isDoctor && (
        <p className="d-note a-gap">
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
          className={user.status === 'Suspended' ? 'm-btn primary' : 'm-btn danger'}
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
    <Modal title={`Activity of ${user.name}`} onClose={closeModal}>
      <div className="a-scroll">
        <AuditList entries={entries.slice(0, 50)} />
      </div>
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

interface ContactForm {
  name: string;
  email: string;
  phone: string;
  address?: string;
}

/** Name and contact details, used for users and for the Admin's own profile. */
function ContactModal(props: {
  title: string;
  note: string;
  start: ContactForm;
  /** Shows the email address without letting anybody change it. */
  fixedEmail?: boolean;
  onSave: (form: ContactForm) => Promise<string | null>;
}) {
  const { closeModal } = useAdmin();
  const [form, setForm] = useState(props.start);
  const [error, setError] = useState('');
  const submit = async (event: FormEvent) => {
    event.preventDefault();
    const problem = await props.onSave(form);
    if (problem) setError(problem);
    else closeModal();
  };
  const input = (key: keyof ContactForm, label: string, type = 'text') => (
    <label className="m-field">
      {label}
      <input
        type={type}
        value={key === 'phone' ? rule.formatPhone(form.phone) : (form[key] ?? '')}
        maxLength={120}
        disabled={key === 'email' && props.fixedEmail}
        onChange={(event) => {
          const { value } = event.target;
          setForm({ ...form, [key]: key === 'phone' ? rule.formatPhone(value) : value });
          setError('');
        }}
      />
    </label>
  );
  return (
    <Modal title={props.title} onClose={closeModal}>
      <form onSubmit={submit} noValidate>
        <p className="d-note">{props.note}</p>
        {input('name', 'Full name')}
        {input('email', 'Email address', 'email')}
        {input('phone', 'Phone number', 'tel')}
        {form.address !== undefined && input('address', 'Address')}
        {error && (
          <p className="form-error" role="alert">
            {error}
          </p>
        )}
        <div className="m-actions">
          <button type="button" className="m-btn" onClick={closeModal}>
            Cancel
          </button>
          <button type="submit" className="m-btn primary">
            Save changes
          </button>
        </div>
      </form>
    </Modal>
  );
}

export function EditUserModal({ id }: { id: string }) {
  const { userById, notify } = useAdmin();
  const user = userById(id);
  if (!user) return null;
  const { name, email, phone, address } = user;
  return (
    <ContactModal
      title={`Edit ${user.role.toLowerCase()}`}
      note="Contact details only. A new email address is also the one to sign in with."
      start={{ name, email, phone, address }}
      onSave={async (form) => {
        const problem = await editUser(id, { ...form, address: form.address ?? '' });
        if (!problem) notify(`The details of ${form.name.trim()} were saved.`);
        return problem;
      }}
    />
  );
}

export function AdminProfileModal() {
  const { profile, saveProfile, notify } = useAdmin();
  const { name, email, phone } = profile;
  return (
    <ContactModal
      title="Edit profile"
      note="Shown in the Admin Dashboard. The email address is used to sign in and stays the same."
      fixedEmail
      start={{ name, email, phone }}
      onSave={async ({ name, phone }) => {
        const problem =
          rule.fullName(name) ??
          rule.phone(phone) ??
          (await saveProfile({ name: name.trim(), phone: rule.cleanPhone(phone) }));
        if (!problem) notify('Profile updated.');
        return problem;
      }}
    />
  );
}
