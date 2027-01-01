import { useEffect, useState, type ReactNode } from 'react';
import Icon, { type IconName } from '../ui/Icon';
import type { SignupRole } from '../../../types/auth';
import { getInitials } from '../../../utils/initials';

export interface ProfileFact { icon: IconName; label: string; value: string }

interface ProfileCardProps {
  role: SignupRole;
  name?: string;
  /** Shown instead of a name, for cards about an application. */
  title?: string;
  /** Line under the name. */
  about?: string;
  photo?: File | null;
  facts: ProfileFact[];
  bloodGroup?: string;
  /** Short word stamped on the card, such as "In review". */
  stamp?: string;
}

/** Text that pops in when it is first typed; a soft bar while it is missing. */
const Typed = ({ value, children }: { value?: string; children?: ReactNode }) =>
  value ? <span className="id-typed">{children ?? value}</span> : <span className="id-blank" />;

/** The profile of a new user. It fills itself while the form is filled in. */
export default function ProfileCard({ role, name = '', title, about, photo, facts, bloodGroup, stamp }: ProfileCardProps) {
  const [picture, setPicture] = useState('');
  useEffect(() => {
    if (!photo?.type.startsWith('image/')) return;
    const url = URL.createObjectURL(photo);
    setPicture(url);
    return () => { URL.revokeObjectURL(url); setPicture(''); };
  }, [photo]);
  const shown = name.trim();

  return (
    <div className="id-card" data-role={role}>
      <div className="id-top">
        <span><Icon name={role === 'doctor' ? 'stethoscope' : 'user'} size={16} /> {role === 'doctor' ? 'Doctor' : 'Patient'} profile</span>
        <svg viewBox="0 0 100 40" aria-hidden="true"><path d="M0 22h38l4-5 4 5h4l4-18 6 30 5-16 3 4h32" pathLength="100" /></svg>
      </div>
      <div className="id-person">
        <span className="id-face">
          {picture ? <img src={picture} alt="" /> : shown ? <b key={getInitials(shown)}>{getInitials(shown)}</b> : <Icon name={role === 'doctor' ? 'doctor' : 'user'} size={34} />}
        </span>
        <span className="id-name">
          <strong><Typed value={title ?? shown}>{title ?? (role === 'doctor' && !/^dr\b/i.test(shown) ? `Dr. ${shown}` : shown)}</Typed></strong>
          <small><Typed value={about} /></small>
        </span>
        {bloodGroup && <span className="id-blood" key={bloodGroup}><b>{bloodGroup}</b></span>}
      </div>
      <dl className="id-facts">
        {facts.map((fact) => (
          <div key={fact.label} className={fact.value ? 'is-filled' : undefined}>
            <dt><Icon name={fact.icon} size={15} /> {fact.label}</dt>
            <dd><Typed value={fact.value} /></dd>
          </div>
        ))}
      </dl>
      {stamp && <span className="id-stamp">{stamp}</span>}
    </div>
  );
}
