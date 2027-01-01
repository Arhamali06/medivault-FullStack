import { useState } from 'react';
import { Link } from 'react-router-dom';
import AuthLayout from '../../layouts/AuthLayout';
import CardHeader from '../../components/auth/CardHeader';
import RoleCard, { type RoleOption } from '../../components/auth/RoleCard';
import ProfileCard from '../../components/auth/stage/ProfileCard';
import { illustrations } from '../../assets/auth';
import { useDocumentTitle } from '../../hooks/useDocumentTitle';
import { AUTH_ROUTES } from '../../routes/paths';
import type { SignupRole } from '../../types/auth';

const ROLES: readonly RoleOption[] = [
  {
    id: 'patient', title: 'I’m a Patient', to: AUTH_ROUTES.signupPatient, image: illustrations.clipboard,
    description: 'Keep your health records in one place and stay in touch with your doctors.',
    perks: ['Store and share records', 'Book appointments'],
  },
  {
    id: 'doctor', title: 'I’m a Doctor', to: AUTH_ROUTES.signupDoctor, image: illustrations.doctor,
    description: 'Review shared records and coordinate care with your patients.',
    perks: ['Access shared records', 'Manage appointments'],
  },
];

/** The card on the stage shows an example of the profile that will be made. */
const EXAMPLES: Record<SignupRole, Parameters<typeof ProfileCard>[0]> = {
  patient: {
    role: 'patient', name: 'Your Name', about: 'All your records in one place', bloodGroup: 'B+',
    facts: [{ icon: 'file', label: 'Records', value: 'Safe' }, { icon: 'calendar', label: 'Next visit', value: 'Booked' }],
  },
  doctor: {
    role: 'doctor', name: 'Your Name', about: 'Your patients in one place',
    facts: [{ icon: 'people', label: 'Patients', value: 'Connected' }, { icon: 'clock', label: 'Your day', value: 'Planned' }],
  },
};

const SAY: Record<SignupRole, string> = {
  patient: 'Three short steps, and your health has a home.',
  doctor: 'Welcome, doctor! Keep your license and documents at hand.',
};

export default function RoleSelectionPage() {
  useDocumentTitle('Create your account');
  const [role, setRole] = useState<SignupRole | null>(null);

  return (
    <AuthLayout
      mood={role ? 'happy' : 'idle'} say={role ? SAY[role] : 'Hello! Nice to meet you. Who are you?'}
      scene={<ProfileCard key={role ?? 'patient'} {...EXAMPLES[role ?? 'patient']} />}
    >
      <CardHeader title="Create your account" subtitle="Choose how you’ll use MediVault." />
      <div className="roles">
        {ROLES.map((option) => <RoleCard key={option.id} option={option} onLook={setRole} />)}
      </div>
      <p className="mv-card__foot">Already have an account? <Link to={AUTH_ROUTES.login} className="link">Sign In</Link></p>
    </AuthLayout>
  );
}
