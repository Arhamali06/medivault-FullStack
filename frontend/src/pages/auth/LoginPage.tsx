import { Link, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import AuthLayout from '../../layouts/AuthLayout';
import CardHeader from '../../components/auth/CardHeader';
import GoogleSignIn from '../../components/auth/GoogleSignIn';
import RecordStack from '../../components/auth/stage/RecordStack';
import Alert from '../../components/auth/ui/Alert';
import Button from '../../components/auth/ui/Button';
import Checkbox from '../../components/auth/ui/Checkbox';
import PasswordField from '../../components/auth/ui/PasswordField';
import TextField from '../../components/auth/ui/TextField';
import { useAuth } from '../../hooks/useAuth';
import { useDocumentTitle } from '../../hooks/useDocumentTitle';
import { useForm } from '../../hooks/useForm';
import { AuthError } from '../../services/auth/authError';
import { AUTH_ROUTES, PATIENT_ROUTES, pathAfterLogin } from '../../routes/paths';
import type { LoginValues } from '../../types/auth';
import { greeting } from '../../utils/greeting';
import { googleProblem } from '../../utils/googleProblem';
import { validateLogin } from '../../utils/validation/authValidation';

export default function LoginPage() {
  useDocumentTitle('Sign In');
  const { login, notice, getRememberedEmail, getWaitingSignup } = useAuth();
  const navigate = useNavigate();
  const { state } = useLocation();
  const [search] = useSearchParams();
  const problem = notice || googleProblem(search.get('error'));
  const remembered = getRememberedEmail();
  const waiting = getWaitingSignup();

  const form = useForm<LoginValues>({
    initialValues: { email: remembered, password: '', rememberMe: Boolean(remembered) },
    validate: validateLogin,
    onSubmit: async (values) => {
      try {
        const user = await login(values);
        navigate(pathAfterLogin(user.role, state) ?? AUTH_ROUTES.login, { replace: true });
      } catch (error) {
        if (!(error instanceof AuthError) || error.code !== 'CHANGES_REQUESTED') throw error;
        navigate(AUTH_ROUTES.doctorCorrection);
      }
    },
  });

  return (
    <AuthLayout
      scene={<RecordStack />} mood={form.formError ? 'sorry' : 'idle'}
      say={form.formError ? 'That did not work. Let us try it again.' : `${greeting()}! Your records are waiting for you.`}
      hints={{ email: 'The one you signed up with.' }}
    >
      <CardHeader title="Welcome back" subtitle="Sign in to open your health records." />

      <form className="form form--stack" onSubmit={form.handleSubmit} noValidate ref={form.formRef}>
        {form.formError ? <Alert tone="error">{form.formError}</Alert> : problem && <Alert tone="error">{problem}</Alert>}
        {waiting && (
          <Alert tone="info">
            The sign-up of <strong>{waiting.email}</strong> is not finished. <Link to={AUTH_ROUTES.verifyEmail} className="link">Enter the code</Link>
          </Alert>
        )}

        <TextField
          {...form.field('email')} valid={false} type="email" label="Email Address" icon="mail" aria-required="true"
          placeholder="Enter your email address" autoComplete="email" inputMode="email"
        />
        <PasswordField
          {...form.field('password')} valid={false} label="Password" icon="lock" aria-required="true"
          placeholder="Enter your password" autoComplete="current-password"
        />

        <div className="form__row">
          <Checkbox {...form.checkbox('rememberMe')}>Remember Me</Checkbox>
          <Link to={AUTH_ROUTES.forgotPassword} className="link">Forgot Password?</Link>
        </div>

        <Button type="submit" className="mv-btn--lg" loading={form.submitting} loadingLabel="Signing in…">Sign In</Button>
      </form>

      <GoogleSignIn path={pathAfterLogin('patient', state) ?? PATIENT_ROUTES.home} note="For patients only. Doctors sign in with their email and password." />
      <p className="mv-card__foot">Don’t have an account? <Link to={AUTH_ROUTES.signup} className="link">Sign Up</Link></p>
    </AuthLayout>
  );
}
