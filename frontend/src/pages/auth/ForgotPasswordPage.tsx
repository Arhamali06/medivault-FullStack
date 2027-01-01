import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import AuthLayout from '../../layouts/AuthLayout';
import CardHeader from '../../components/auth/CardHeader';
import StatusPanel from '../../components/auth/StatusPanel';
import MailCard from '../../components/auth/stage/MailCard';
import Alert from '../../components/auth/ui/Alert';
import Button from '../../components/auth/ui/Button';
import Icon from '../../components/auth/ui/Icon';
import TextField from '../../components/auth/ui/TextField';
import { useAuth } from '../../hooks/useAuth';
import { useDocumentTitle } from '../../hooks/useDocumentTitle';
import { useForm } from '../../hooks/useForm';
import { AUTH_ROUTES } from '../../routes/paths';
import type { ForgotPasswordValues, PasswordResetResult } from '../../types/auth';
import { validateForgotPassword } from '../../utils/validation/authValidation';

interface SentState extends PasswordResetResult { email: string }

export default function ForgotPasswordPage() {
  useDocumentTitle('Forgot Password');
  const { requestPasswordReset } = useAuth();
  const navigate = useNavigate();
  const [sent, setSent] = useState<SentState | null>(null);
  const [resending, setResending] = useState(false);

  const form = useForm<ForgotPasswordValues>({
    initialValues: { email: '' },
    validate: validateForgotPassword,
    onSubmit: async ({ email }) => {
      const result = await requestPasswordReset(email);
      setSent({ ...result, email: email.trim() });
    },
  });

  const resend = async () => {
    if (!sent) return;
    setResending(true);
    try {
      await requestPasswordReset(sent.email);
    } finally {
      setResending(false);
    }
  };

  return (
    <AuthLayout
      showBack scene={<MailCard state={sent ? 'sent' : 'waiting'} />} mood={sent ? 'happy' : form.formError ? 'sorry' : 'idle'}
      say={sent ? 'Done! Have a look at your inbox.' : 'No problem, this happens to everybody.'}
      hints={{ email: 'The one you signed up with.' }}
    >
      {sent ? (
        <StatusPanel
          icon="mail" title={sent.emailSent ? 'Check your inbox' : 'Request received'}
          actions={
            <>
              <Button type="button" onClick={() => navigate(AUTH_ROUTES.login)} withArrow={false} leading={<Icon name="arrowLeft" size={20} />}>
                Back to Login
              </Button>
              {sent.emailSent && (
                <Button type="button" className="mv-btn--ghost" withArrow={false} loading={resending} loadingLabel="Sending…" onClick={resend}>
                  Resend email
                </Button>
              )}
            </>
          }
        >
          {sent.emailSent ? (
            <>
              If an account exists for <strong>{sent.email}</strong>, you’ll receive password reset instructions shortly.
              Don’t see it? Check your spam folder.
            </>
          ) : (
            sent.message
          )}
        </StatusPanel>
      ) : (
        <>
          <CardHeader title="Forgot your password?" subtitle="We’ll email you a secure link to choose a new one." />
          <form className="form form--stack" onSubmit={form.handleSubmit} noValidate ref={form.formRef}>
            {form.formError && <Alert tone="error">{form.formError}</Alert>}
            <TextField
              {...form.field('email')} type="email" label="Email Address" icon="mail" required
              placeholder="Enter your email address" autoComplete="email" inputMode="email"
            />
            <Button type="submit" className="mv-btn--lg" loading={form.submitting} loadingLabel="Sending link…">Send Reset Link</Button>
          </form>
        </>
      )}
    </AuthLayout>
  );
}
