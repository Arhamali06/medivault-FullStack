import { Link, useNavigate } from 'react-router-dom';
import AuthLayout from '../../layouts/AuthLayout';
import GoogleSignIn from '../../components/auth/GoogleSignIn';
import LegalLink from '../../components/auth/LegalLink';
import SteppedForm, { type FormStep } from '../../components/auth/SteppedForm';
import ProfileCard from '../../components/auth/stage/ProfileCard';
import Checkbox from '../../components/auth/ui/Checkbox';
import ChoiceField from '../../components/auth/ui/ChoiceField';
import PasswordField from '../../components/auth/ui/PasswordField';
import PasswordGuide from '../../components/auth/ui/PasswordGuide';
import TextField from '../../components/auth/ui/TextField';
import { BLOOD_GROUPS, GENDERS } from '../../config/formOptions';
import { useAuth } from '../../hooks/useAuth';
import { useDocumentTitle } from '../../hooks/useDocumentTitle';
import { useForm } from '../../hooks/useForm';
import { AUTH_ROUTES, PATIENT_ROUTES } from '../../routes/paths';
import { showDay, todayKey } from '../../utils/dates';
import type { PatientValues } from '../../types/auth';
import { validatePatient } from '../../utils/validation/authValidation';
import { formatPhone } from '../../utils/validation/rules';

const INITIAL: PatientValues = {
  fullName: '', email: '', phone: '', dateOfBirth: '', gender: '', bloodGroup: '',
  address: '', password: '', confirmPassword: '', acceptTerms: false,
};

/** What the robot says about the fields. */
const HINTS = {
  fullName: 'I write it on your card while you type.',
  dateOfBirth: 'Your age helps doctors to read your results.',
  phone: 'Start with 3. I add the +92 for you.',
  bloodGroup: 'Not sure? You can add it later.',
  address: 'You can leave this empty.',
  email: 'I will send a 6-digit code to this address.',
};

export default function PatientRegistrationPage() {
  useDocumentTitle('Patient Registration');
  const { registerPatient } = useAuth();
  const navigate = useNavigate();
  const today = todayKey();

  const form = useForm<PatientValues>({
    initialValues: INITIAL,
    validate: validatePatient,
    onSubmit: async (values) => {
      await registerPatient(values);
      navigate(AUTH_ROUTES.verifyEmail, { replace: true });
    },
  });

  const { fullName, dateOfBirth, gender, phone, bloodGroup, address, email } = form.values;
  const firstName = form.errors.fullName ? '' : fullName.trim().split(/\s+/)[0];

  const steps: FormStep<PatientValues>[] = [
    {
      label: 'About you',
      lead: 'First, tell us who you are',
      fields: ['fullName', 'dateOfBirth', 'gender'],
      content: (
        <div className="form__grid">
          <TextField {...form.field('fullName')} className="span-2" label="Full Name" icon="user" required placeholder="Enter your full name" autoComplete="name" />
          <TextField {...form.field('dateOfBirth')} className="span-2" type="date" max={today} label="Date of Birth" icon="calendar" required autoComplete="bday" />
          <ChoiceField {...form.field('gender')} className="span-2" label="Gender" required options={GENDERS} />
        </div>
      ),
    },
    {
      label: 'Contact',
      lead: firstName ? `Nice to meet you, ${firstName}! How can your doctors reach you?` : 'How can your doctors reach you?',
      fields: ['phone', 'bloodGroup', 'address'],
      content: (
        <div className="form__grid">
          <TextField {...form.field('phone')} className="span-2" value={formatPhone(form.values.phone)} onChange={(e) => form.setValue('phone', formatPhone(e.target.value))} type="tel" label="Phone Number" icon="phone" required placeholder="+92 300 1234567" autoComplete="tel" />
          <ChoiceField {...form.field('bloodGroup')} className="span-2 choice--blood" label="Blood Group" noneLabel="Not sure" options={BLOOD_GROUPS} />
          <TextField {...form.field('address')} className="span-2" label="Address" icon="pin" placeholder="Enter your address (optional)" autoComplete="street-address" />
        </div>
      ),
    },
    {
      label: 'Account',
      lead: 'Last step. Choose how you will sign in',
      fields: ['email', 'password', 'confirmPassword', 'acceptTerms'],
      content: (
        <>
          <div className="form__grid">
            <TextField {...form.field('email')} className="span-2" type="email" label="Email Address" icon="mail" required placeholder="you@example.com" autoComplete="email" />
            <PasswordField {...form.field('password')} label="Password" icon="lock" required placeholder="Create a strong password" autoComplete="new-password" />
            <PasswordField {...form.field('confirmPassword')} label="Confirm Password" icon="lock" required placeholder="Confirm your password" autoComplete="new-password" />
            <PasswordGuide password={form.values.password} />
          </div>
          <Checkbox {...form.checkbox('acceptTerms')}>
            I agree to the <LegalLink kind="terms">Terms and Conditions</LegalLink> and <LegalLink kind="privacy">Privacy Policy</LegalLink>
          </Checkbox>
        </>
      ),
    },
  ];

  return (
    <AuthLayout
      wide showBack hints={HINTS} mood={form.formError ? 'sorry' : 'idle'}
      say={form.formError ? 'Something is not right yet.' : firstName ? `Looking good, ${firstName}!` : 'Hello! Tell me about you, and I fill in your card.'}
      scene={
        <ProfileCard
          role="patient" name={fullName} about={form.errors.email ? '' : email} bloodGroup={bloodGroup}
          facts={[
            { icon: 'calendar', label: 'Born', value: form.errors.dateOfBirth ? '' : showDay(dateOfBirth) },
            { icon: 'gender', label: 'Gender', value: gender },
            { icon: 'phone', label: 'Phone', value: form.errors.phone ? '' : phone },
            { icon: 'pin', label: 'Address', value: address.trim() },
          ]}
        />
      }
    >
      <SteppedForm
        form={form} steps={steps} title="Create your patient account"
        submitLabel="Create Account" submittingLabel="Sending the code…"
        aside={<GoogleSignIn path={PATIENT_ROUTES.home} note="No form and no code. You can add your details later." />}
      />
      <p className="mv-card__foot">Already have an account? <Link to={AUTH_ROUTES.login} className="link">Sign In</Link></p>
    </AuthLayout>
  );
}
