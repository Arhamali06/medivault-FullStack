import type {
  CorrectionValues,
  DoctorCorrection,
  DoctorValues,
  LoginValues,
  PasswordResetResult,
  PatientValues,
  RegistrationResult,
  User,
} from '../../types/auth';

/** What the UI needs for signing in and up. Everything rejects with an AuthError. */
export interface AuthService {
  /** The person behind the session cookie, or null. Rejects when the server cannot be reached. */
  getCurrentUser(): Promise<User | null>;
  signIn(values: LoginValues): Promise<User>;
  signOut(): Promise<void>;
  /** Also signs this person out on other devices. Rejects when `current` is wrong. */
  changePassword(current: string, next: string): Promise<void>;
  registerPatient(values: PatientValues): Promise<RegistrationResult>;
  registerDoctor(values: DoctorValues): Promise<RegistrationResult>;
  requestPasswordReset(email: string): Promise<PasswordResetResult>;
  /** `token` comes from the link in the email. */
  resetPassword(token: string, next: string): Promise<void>;
  /**
   * What a doctor has to send again. Only known right after `signIn` failed with CHANGES_REQUESTED,
   * which means that the password was right; null otherwise.
   */
  getDoctorCorrection(): DoctorCorrection | null;
  submitDoctorCorrection(values: CorrectionValues): Promise<void>;
  /** Email to pre-fill on the login form when "Remember me" was used. */
  getRememberedEmail(): string;
}
