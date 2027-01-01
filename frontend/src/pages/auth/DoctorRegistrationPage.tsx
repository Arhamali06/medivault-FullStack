import { Link, useNavigate } from 'react-router-dom';
import AuthLayout from '../../layouts/AuthLayout';
import DocumentFields from '../../components/auth/DocumentFields';
import LegalLink from '../../components/auth/LegalLink';
import SteppedForm, { type FormStep } from '../../components/auth/SteppedForm';
import ProfileCard from '../../components/auth/stage/ProfileCard';
import Alert from '../../components/auth/ui/Alert';
import ChoiceField from '../../components/auth/ui/ChoiceField';
import Checkbox from '../../components/auth/ui/Checkbox';
import FileField from '../../components/auth/ui/FileField';
import PasswordField from '../../components/auth/ui/PasswordField';
import PasswordGuide from '../../components/auth/ui/PasswordGuide';
import SelectField from '../../components/auth/ui/SelectField';
import TextField from '../../components/auth/ui/TextField';
import { DOCUMENTS, requiredDocuments } from '../../config/doctorDocuments';
import { GENDERS, SPECIALIZATIONS } from '../../config/formOptions';
import { useAuth } from '../../hooks/useAuth';
import { useDocumentTitle } from '../../hooks/useDocumentTitle';
import { useForm } from '../../hooks/useForm';
import { AUTH_ROUTES } from '../../routes/paths';
import type { DoctorValues } from '../../types/auth';
import { validateDoctor } from '../../utils/validation/authValidation';
import { formatCnic, formatPhone } from '../../utils/validation/rules';

const INITIAL: DoctorValues = {
  fullName: '', cnic: '', dateOfBirth: '', gender: '', phone: '', city: '', photo: null,
  licenseNumber: '', licenseExpiry: '', specialization: '', qualifications: '', college: '', graduationYear: '', experience: '', hospital: '',
  cnicFront: null, cnicBack: null, licenseFile: null, degreeFile: null, specializationFile: null, experienceFile: null,
  email: '', password: '', confirmPassword: '', acceptTerms: false,
};

/** What the robot says about the fields. */
const HINTS = {
  fullName: 'Write it exactly as on your CNIC.',
  cnic: 'Just the numbers. I add the dashes.',
  phone: 'Start with 3. I add the +92 for you.',
  photo: 'A friendly face helps patients to choose.',
  licenseNumber: 'You find it on your PMDC license.',
  licenseExpiry: 'The license must still be valid.',
  specialization: 'Patients search for this.',
  qualifications: 'Such as MBBS, FCPS.',
  hospital: 'You can leave this empty.',
  email: 'I will send a 6-digit code to this address.',
};

export default function DoctorRegistrationPage() {
  useDocumentTitle('Doctor Registration');
  const { registerDoctor } = useAuth();
  const navigate = useNavigate();

  const form = useForm<DoctorValues>({
    initialValues: INITIAL,
    validate: validateDoctor,
    onSubmit: async (values) => {
      await registerDoctor(values);
      navigate(AUTH_ROUTES.verifyEmail, { replace: true });
    },
  });

  const { fullName, city, photo, licenseNumber, specialization, qualifications, hospital } = form.values;
  const firstName = form.errors.fullName ? '' : fullName.trim().replace(/^dr\.?\s+/i, '').split(/\s+/)[0];
  const needed = requiredDocuments(specialization);
  const ready = DOCUMENTS.filter(({ kind, field }) => needed.includes(kind) && form.values[field] && !form.errors[field]).length;

  const steps: FormStep<DoctorValues>[] = [
    {
      label: 'About you',
      lead: 'First, tell us who you are',
      fields: ['fullName', 'cnic', 'dateOfBirth', 'gender', 'phone', 'city', 'photo'],
      content: (
        <div className="form__grid">
          <TextField {...form.field('fullName')} label="Full Name (as on CNIC)" icon="user" required placeholder="Enter your full name" autoComplete="name" />
          <TextField {...form.field('cnic')} onChange={(e) => form.setValue('cnic', formatCnic(e.target.value))} label="CNIC Number" icon="idCard" required placeholder="34201-1234567-1" inputMode="numeric" autoComplete="off" />
          <TextField {...form.field('dateOfBirth')} type="date" label="Date of Birth" icon="calendar" required autoComplete="bday" />
          <TextField {...form.field('city')} label="City" icon="pin" required placeholder="e.g. Gujrat" autoComplete="address-level2" />
          <ChoiceField {...form.field('gender')} className="span-2" label="Gender" required options={GENDERS} />
          <TextField {...form.field('phone')} value={formatPhone(form.values.phone)} onChange={(e) => form.setValue('phone', formatPhone(e.target.value))} type="tel" label="Phone Number" icon="phone" required placeholder="+92 300 1234567" autoComplete="tel" />
          <FileField {...form.file('photo')} label="Profile Photo" hint="Optional, shown to patients" icon="camera" accept="image/jpeg,image/png" />
        </div>
      ),
    },
    {
      label: 'Your work',
      lead: firstName ? `Nice to meet you, Dr. ${firstName}! Tell us about your work` : 'Tell us about your medical background',
      fields: ['licenseNumber', 'licenseExpiry', 'specialization', 'qualifications', 'college', 'graduationYear', 'experience', 'hospital'],
      content: (
        <div className="form__grid">
          <TextField {...form.field('licenseNumber')} label="PMDC Registration No." icon="stethoscope" required placeholder="Enter your PMDC number" />
          <TextField {...form.field('licenseExpiry')} type="date" label="License Expiry Date" icon="calendar" required />
          <SelectField {...form.field('specialization')} label="Specialization" icon="doctor" required placeholder="Select specialization" options={SPECIALIZATIONS} />
          <TextField {...form.field('qualifications')} label="Qualifications" icon="cap" required placeholder="e.g. MBBS, FCPS" />
          <TextField {...form.field('college')} label="Medical College" icon="building" required placeholder="Where you graduated" />
          <TextField {...form.field('graduationYear')} label="Graduation Year" icon="calendar" required placeholder="e.g. 2018" inputMode="numeric" maxLength={4} />
          <TextField {...form.field('experience')} label="Years of Experience" icon="bag" required placeholder="e.g. 5" inputMode="numeric" maxLength={2} />
          <TextField {...form.field('hospital')} label="Hospital / Clinic" icon="building" placeholder="Optional" />
        </div>
      ),
    },
    {
      label: 'Documents',
      lead: 'Show us that you are a doctor',
      fields: DOCUMENTS.map(({ field }) => field),
      content: (
        <>
          <DocumentFields form={form} kinds={DOCUMENTS.map(({ kind }) => kind)} required={needed} />
          <p className="uploads__note">PDF, JPG or PNG, up to 5 MB each. Only the administrator can see them.</p>
        </>
      ),
    },
    {
      label: 'Account',
      lead: 'Last step. Choose how you will sign in',
      fields: ['email', 'password', 'confirmPassword', 'acceptTerms'],
      content: (
        <>
          <div className="form__grid">
            <TextField {...form.field('email')} className="span-2" type="email" label="Email Address" icon="mail" required placeholder="you@hospital.com" autoComplete="email" />
            <PasswordField {...form.field('password')} label="Password" icon="lock" required placeholder="Create a strong password" autoComplete="new-password" />
            <PasswordField {...form.field('confirmPassword')} label="Confirm Password" icon="lock" required placeholder="Confirm your password" autoComplete="new-password" />
            <PasswordGuide password={form.values.password} />
          </div>
          <Checkbox {...form.checkbox('acceptTerms')}>
            I agree to the <LegalLink kind="terms">Terms and Conditions</LegalLink> and <LegalLink kind="privacy">Privacy Policy</LegalLink>
          </Checkbox>
          <Alert tone="info">
            We email you a code to verify your address. Then our administration team checks your details and documents.
            You can open the Doctor Dashboard after your account is approved.
          </Alert>
        </>
      ),
    },
  ];

  return (
    <AuthLayout
      wide showBack hints={HINTS} mood={form.formError ? 'sorry' : 'idle'}
      say={form.formError ? 'Something is not right yet.' : firstName ? `Looking good, Dr. ${firstName}!` : 'Welcome, doctor! I fill in your card while you type.'}
      scene={
        <ProfileCard
          role="doctor" name={fullName} about={[specialization, qualifications.trim()].filter(Boolean).join(' · ')} photo={form.errors.photo ? null : photo}
          facts={[
            { icon: 'stethoscope', label: 'PMDC number', value: form.errors.licenseNumber ? '' : licenseNumber.trim() },
            { icon: 'building', label: 'Hospital', value: hospital.trim() },
            { icon: 'pin', label: 'City', value: city.trim() },
            { icon: 'file', label: 'Documents', value: ready ? `${ready} of ${needed.length} ready` : '' },
          ]}
        />
      }
    >
      <SteppedForm
        form={form} steps={steps} title="Create your doctor account"
        submitLabel="Create Account" submittingLabel="Submitting…"
      />
      <p className="mv-card__foot">Already have an account? <Link to={AUTH_ROUTES.login} className="link">Sign In</Link></p>
    </AuthLayout>
  );
}
