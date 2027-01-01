import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import AuthLayout from '../../layouts/AuthLayout';
import CardHeader from '../../components/auth/CardHeader';
import StatusPanel from '../../components/auth/StatusPanel';
import MailCard from '../../components/auth/stage/MailCard';
import Alert from '../../components/auth/ui/Alert';
import Button from '../../components/auth/ui/Button';
import CodeField from '../../components/auth/ui/CodeField';
import { useAuth } from '../../hooks/useAuth';
import { useDocumentTitle } from '../../hooks/useDocumentTitle';
import { useForm } from '../../hooks/useForm';
import { AUTH_ROUTES } from '../../routes/paths';
import { AuthError } from '../../services/auth/authError';
import type { DoctorPendingState, FormErrors, VerifyEmailValues } from '../../types/auth';

/** The server refuses to send another code earlier. */
const RESEND_SECONDS = 60;

const validate = ({ code }: VerifyEmailValues): FormErrors<VerifyEmailValues> =>
  /^\d{6}$/.test(code) ? {} : { code: 'Enter the 6 numbers from the email' };

const secondsLeft = (sentAt: number) => Math.min(RESEND_SECONDS, Math.max(0, Math.ceil(RESEND_SECONDS - (Date.now() - sentAt) / 1000)));

/** The last step of signing up. The account is made when the code from the email is right. */
export default function VerifyEmailPage() {
  useDocumentTitle('Verify Email');
  const { verifyEmail, resendCode, getWaitingSignup } = useAuth();
  const navigate = useNavigate();
  const [signup] = useState(getWaitingSignup);
  const [state, setState] = useState<'waiting' | 'done' | 'gone'>(signup ? 'waiting' : 'gone');
  const [sentAt, setSentAt] = useState(signup?.sentAt ?? 0);
  const [left, setLeft] = useState(() => secondsLeft(sentAt));
  const [resending, setResending] = useState(false);
  const [resent, setResent] = useState<{ tone: 'success' | 'error'; text: string } | null>(null);

  useEffect(() => {
    setLeft(secondsLeft(sentAt));
    const timer = window.setInterval(() => setLeft(secondsLeft(sentAt)), 1000);
    return () => window.clearInterval(timer);
  }, [sentAt]);

  /** An expired sign-up cannot be finished any more; everything else is shown in the form. */
  const isGone = (error: unknown) => {
    const gone = error instanceof AuthError && error.code === 'SIGNUP_GONE';
    if (gone) setState('gone');
    return gone;
  };

  const form = useForm<VerifyEmailValues>({
    initialValues: { code: '' },
    validate,
    onSubmit: async ({ code }) => {
      setResent(null);
      try {
        await verifyEmail(code);
      } catch (error) {
        if (isGone(error)) return;
        throw error;
      }
      if (signup?.role !== 'doctor') {
        setState('done');
        return;
      }
      const next: DoctorPendingState = {
        email: signup.email,
        notice: 'Your email is verified. Your application and documents were sent to the administrator. You can sign in once it is approved.',
      };
      navigate(AUTH_ROUTES.doctorPending, { replace: true, state: next });
    },
  });

  // The sixth digit sends the code. A refused one waits for the button or another digit.
  const { code } = form.values;
  const { formRef } = form;
  const tried = useRef('');
  useEffect(() => {
    if (code.length !== 6 || code === tried.current) return;
    tried.current = code;
    formRef.current?.requestSubmit();
  }, [code, formRef]);

  const problem = form.formError || form.serverErrors.code;

  const resend = async () => {
    setResending(true);
    setResent(null);
    try {
      await resendCode();
      setSentAt(Date.now());
      form.setValue('code', '');
      setResent({ tone: 'success', text: 'We sent a new code. The old one does not work any more.' });
    } catch (error) {
      if (!isGone(error)) {
        setResent({ tone: 'error', text: error instanceof AuthError ? error.message : 'Something went wrong. Please try again.' });
      }
    } finally {
      setResending(false);
    }
  };

  return (
    <AuthLayout
      showBack mood={state === 'done' ? 'happy' : state === 'gone' || problem ? 'sorry' : form.submitting ? 'reading' : 'idle'}
      say={state === 'done' ? 'Hooray! Welcome to MediVault.' : state === 'gone' ? 'I could not find your sign-up.' : problem ? 'Hmm, that is not the code.' : 'The code is on its way to your inbox.'}
      hints={{ code: 'Type or paste it. I check it at once.' }}
      scene={<MailCard code={code} state={state === 'done' ? 'done' : 'waiting'} />}
    >
      {state === 'waiting' && signup ? (
        <>
          <CardHeader
            title="Check your email"
            subtitle={<>We sent a 6-digit code to <strong className="code-email">{signup.email}</strong></>}
          />
          <form className="form form--stack" onSubmit={form.handleSubmit} noValidate ref={form.formRef}>
            {form.formError && <Alert tone="error">{form.formError}</Alert>}
            {resent && <Alert tone={resent.tone}>{resent.text}</Alert>}
            <CodeField
              {...form.field('code')} autoFocus
              onChange={(e) => form.setValue('code', e.target.value.replace(/\D/g, '').slice(0, 6))}
            />
            <Button type="submit" className="mv-btn--lg" loading={form.submitting} loadingLabel="Checking…">Verify Email</Button>
            <Button
              type="button" className="mv-btn--ghost" withArrow={false} disabled={left > 0 || form.submitting}
              loading={resending} loadingLabel="Sending…" onClick={resend}
            >
              {left > 0 ? `Send a new code in ${left}s` : 'Send a new code'}
            </Button>
          </form>
          <p className="code-hint">
            The code works for 10 minutes. Don’t see the email? <strong>Look in your Spam folder</strong> and mark it as “Not spam”.
          </p>
          <p className="mv-card__foot">
            Wrong email address? <Link to={signup.role === 'doctor' ? AUTH_ROUTES.signupDoctor : AUTH_ROUTES.signupPatient} className="link">Sign up again</Link>
          </p>
        </>
      ) : state === 'done' ? (
        <StatusPanel
          celebrate icon="check" title="Your account is ready"
          actions={<Button type="button" onClick={() => navigate(AUTH_ROUTES.login, { replace: true })}>Continue to Sign In</Button>}
        >
          Welcome to MediVault! Your email <strong>{signup?.email}</strong> is verified. You can now sign in with your email and password.
        </StatusPanel>
      ) : (
        <StatusPanel
          icon="alert" title="No sign-up is waiting"
          actions={<Button type="button" onClick={() => navigate(AUTH_ROUTES.signup, { replace: true })}>Sign Up</Button>}
        >
          It was already finished or has expired. Sign in, or sign up again to get a new code.
        </StatusPanel>
      )}
    </AuthLayout>
  );
}
