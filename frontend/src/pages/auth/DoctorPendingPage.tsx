import { useLocation, useNavigate } from 'react-router-dom';
import AuthLayout from '../../layouts/AuthLayout';
import CardHeader from '../../components/auth/CardHeader';
import ProfileCard from '../../components/auth/stage/ProfileCard';
import Alert from '../../components/auth/ui/Alert';
import Button from '../../components/auth/ui/Button';
import Icon, { type IconName } from '../../components/auth/ui/Icon';
import { useDocumentTitle } from '../../hooks/useDocumentTitle';
import { AUTH_ROUTES } from '../../routes/paths';
import type { DoctorPendingState } from '../../types/auth';

type Step = { icon: IconName; title: string; text: string; state: 'done' | 'current' | 'next' };

const SUBMITTED: Step = { icon: 'check', title: 'Application submitted', text: 'We received your details.', state: 'done' };

const STEPS: Step[] = [
  SUBMITTED,
  { icon: 'clock', title: 'Credentials under review', text: 'Our team is checking your documents, license and qualifications.', state: 'current' },
  { icon: 'doctor', title: 'Dashboard access', text: 'You’ll be able to sign in once you’re approved.', state: 'next' },
];

export default function DoctorPendingPage() {
  useDocumentTitle('Verification Pending');
  const navigate = useNavigate();
  const state = (useLocation().state ?? null) as DoctorPendingState | null;

  return (
    <AuthLayout
      mood="happy" say="Thank you, doctor! We take it from here."
      scene={
        <ProfileCard
          role="doctor" title="Your application" about={state?.email} stamp="In review"
          facts={[{ icon: 'file', label: 'Details', value: 'Received' }, { icon: 'clock', label: 'Decision', value: 'On its way' }]}
        />
      }
    >
      <CardHeader
        title="Your account is awaiting approval"
        subtitle={state?.email ? <>Application of <strong>{state.email}</strong>. Sign in to see its state.</> : 'Sign in with your email and password to see the state of your application.'}
      />

      <ol className="track">
        {STEPS.map((s) => (
          <li key={s.title} className={`track__item is-${s.state}`}>
            <span className="track__icon"><Icon name={s.icon} size={20} /></span>
            <span><strong>{s.title}</strong>{s.text}</span>
          </li>
        ))}
      </ol>

      {state?.notice && <Alert tone="info">{state.notice}</Alert>}

      <div className="status__actions">
        <Button type="button" className="mv-btn--ghost" withArrow={false} leading={<Icon name="arrowLeft" size={20} />} onClick={() => navigate(AUTH_ROUTES.login, { replace: true })}>
          Back to Login
        </Button>
      </div>
    </AuthLayout>
  );
}
