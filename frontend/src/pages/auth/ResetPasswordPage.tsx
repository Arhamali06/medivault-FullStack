import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import AuthLayout from '../../layouts/AuthLayout';
import CardHeader from '../../components/auth/CardHeader';
import StatusPanel from '../../components/auth/StatusPanel';
import Alert from '../../components/auth/ui/Alert';
import Button from '../../components/auth/ui/Button';
import PasswordField from '../../components/auth/ui/PasswordField';
import { illustrations } from '../../assets/auth';
import { useAuth } from '../../hooks/useAuth';
import { useDocumentTitle } from '../../hooks/useDocumentTitle';
import { useForm } from '../../hooks/useForm';
import { AUTH_ROUTES } from '../../routes/paths';
import type { FormErrors, ResetPasswordValues } from '../../types/auth';
import * as rule from '../../utils/validation/rules';

const validate = ({ password, confirmPassword }: ResetPasswordValues): FormErrors<ResetPasswordValues> => {
  const first = rule.password(password);
  const second = rule.confirmPassword(password, confirmPassword);
  return { ...(first && { password: first }), ...(second && { confirmPassword: second }) };
};

/** Opens from the link in the email. */
export default function ResetPasswordPage() {
  useDocumentTitle('New Password');
  const { resetPassword } = useAuth();
  const navigate = useNavigate();
  const [token] = useState(() => new URLSearchParams(window.location.search).get('token') ?? '');
  const [done, setDone] = useState(false);
  // The secret of the link does not stay in the address bar or the history.
  useEffect(() => window.history.replaceState(window.history.state, '', AUTH_ROUTES.resetPassword), []);

  const form = useForm<ResetPasswordValues>({
    initialValues: { password: '', confirmPassword: '' },
    validate,
    onSubmit: async ({ password }) => {
      await resetPassword(token, password);
      setDone(true);
    },
  });

  if (!token || done) {
    return (
      <AuthLayout title="New" accent="Password" art={illustrations.hero} lead="Keep your account safe with a strong password.">
        <StatusPanel
          icon={done ? 'check' : 'alert'} title={done ? 'Your password was changed' : 'This link does not work'}
          actions={
            <Button type="button" onClick={() => navigate(done ? AUTH_ROUTES.login : AUTH_ROUTES.forgotPassword, { replace: true })}>
              {done ? 'Go to Login' : 'Ask for a new link'}
            </Button>
          }
        >
          {done
            ? 'You were signed out on all devices. Sign in with your new password.'
            : 'It has expired or was already used. A link works once, for one hour.'}
        </StatusPanel>
      </AuthLayout>
    );
  }
  return (
    <AuthLayout title="New" accent="Password" art={illustrations.hero} lead="Keep your account safe with a strong password.">
      <CardHeader large title="Choose a new password" subtitle="At least 8 characters, with a letter and a number." />
      <form className="form form--stack" onSubmit={form.handleSubmit} noValidate ref={form.formRef}>
        {form.formError && <Alert tone="error">{form.formError}</Alert>}
        <PasswordField {...form.field('password')} label="New password" aria-required="true" placeholder="Enter a new password" autoComplete="new-password" />
        <PasswordField {...form.field('confirmPassword')} label="Repeat the password" aria-required="true" placeholder="Enter it again" autoComplete="new-password" />
        <Button type="submit" className="mv-btn--lg" loading={form.submitting} loadingLabel="Saving…">Save password</Button>
      </form>
      <p className="mv-card__foot"><Link to={AUTH_ROUTES.login} className="link">Back to Sign In</Link></p>
    </AuthLayout>
  );
}
