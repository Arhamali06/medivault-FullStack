import { Link } from 'react-router-dom';
import type { SignupRole } from '../../types/auth';
import Icon from './ui/Icon';

export interface RoleOption {
  id: SignupRole;
  title: string;
  description: string;
  image: string;
  perks: readonly string[];
  to: string;
}

interface RoleCardProps { option: RoleOption; onLook: (role: SignupRole) => void }

/** One click opens the form of this role. */
export default function RoleCard({ option, onLook }: RoleCardProps) {
  return (
    <Link to={option.to} className="role" onPointerEnter={() => onLook(option.id)} onFocus={() => onLook(option.id)}>
      <span className="role__art"><img src={option.image} alt="" /></span>
      <span className="role__text">
        <strong>{option.title}</strong>
        <span className="role__desc">{option.description}</span>
        <span className="role__perks">{option.perks.map((perk) => <span key={perk}><Icon name="check" size={14} /> {perk}</span>)}</span>
      </span>
      <span className="role__go"><Icon name="arrowRight" size={20} /></span>
    </Link>
  );
}
