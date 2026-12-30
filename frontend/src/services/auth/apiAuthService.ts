import { DOCUMENTS } from '../../config/doctorDocuments';
import type { DoctorCorrection, DocumentValues, SignupRole, User } from '../../types/auth';
import { resizePhoto } from '../../utils/resizePhoto';
import { ApiError, request, type RequestOptions } from '../api';
import { AuthError, type AuthErrorCode } from './authError';
import type { AuthService } from './authService';
import { getRememberedEmail, setRememberedEmail } from './rememberedEmail';
import { getWaitingSignup, setWaitingSignup } from './waitingSignup';

interface Me {
  user: User;
  /** Why a doctor may not use the dashboard yet. */
  problem: { code: string; message: string } | null;
}

/** Errors of the server that need other words or their own code. */
const KNOWN: Record<string, { code: AuthErrorCode; message?: string }> = {
  INVALID_EMAIL_OR_PASSWORD: {
    code: 'INVALID_CREDENTIALS',
    message: 'Incorrect email or password. Please try again.',
  },
  INVALID_PASSWORD: {
    code: 'INVALID_CREDENTIALS',
    message: 'Your current password is incorrect.',
  },
  INVALID_TOKEN: {
    code: 'UNKNOWN',
    message: 'This link has expired or was already used. Ask for a new one.',
  },
  ACCOUNT_BLOCKED: { code: 'ACCOUNT_BLOCKED' },
  SIGNUP_GONE: { code: 'SIGNUP_GONE' },
};

/** Asks the server; what goes wrong becomes an AuthError, which the forms understand. */
async function ask<T = unknown>(path: string, options?: RequestOptions): Promise<T> {
  try {
    return await request<T>(path, options);
  } catch (error) {
    if (!(error instanceof ApiError)) throw error;
    const known = KNOWN[error.code];
    const message =
      error.status === 429 && error.code === 'UNKNOWN'
        ? 'Too many attempts. Wait a few minutes and try again.'
        : (known?.message ?? error.message);
    throw new AuthError(known?.code ?? 'UNKNOWN', message, error.fields);
  }
}

const post = <T>(path: string, body: object = {}) => ask<T>(path, { method: 'POST', body });

function addDocuments(form: FormData, values: DocumentValues): void {
  DOCUMENTS.forEach(({ field }) => {
    const file = values[field];
    if (file) form.append(field, file);
  });
}

async function startSignup(role: SignupRole, body: object): Promise<void> {
  const { id, email } = await post<{ id: string; email: string }>(`/register/${role}`, body);
  setWaitingSignup({ id, email, role, sentAt: Date.now() });
}

/** Asks something about the waiting sign-up, and forgets it when the server does not know it any more. */
async function askAboutSignup(path: string, body: object = {}): Promise<void> {
  try {
    await post(path, { id: getWaitingSignup()?.id ?? '-', ...body });
  } catch (error) {
    if (error instanceof AuthError && error.code === 'SIGNUP_GONE') setWaitingSignup(null);
    throw error;
  }
}

/** What a doctor has to send again. Known after they signed in; forgotten on a reload. */
let correction: DoctorCorrection | null = null;

export const apiAuthService: AuthService = {
  async getCurrentUser() {
    try {
      const { user, problem } = await request<Me>('/me');
      return problem ? null : user;
    } catch (error) {
      // Signed out or suspended. Anything else is a problem of the connection.
      if (error instanceof ApiError && [401, 403].includes(error.status)) return null;
      throw error;
    }
  },

  async signIn({ email, password, rememberMe }) {
    correction = null;
    await post('/auth/sign-in/email', { email: email.trim(), password, rememberMe });
    const { user, problem } = await ask<Me>('/me');
    if (problem?.code === 'CHANGES_REQUESTED') {
      // The session stays, because sending the documents needs it.
      ({ correction } = await ask<{ correction: DoctorCorrection | null }>('/application'));
      if (correction) throw new AuthError('CHANGES_REQUESTED', problem.message);
    }
    if (problem) {
      await post('/auth/sign-out');
      throw new AuthError('ACCOUNT_BLOCKED', problem.message);
    }
    setRememberedEmail(rememberMe ? user.email : null);
    return user;
  },

  async hasGoogle() {
    const { google } = await request<{ google: boolean }>('/sign-in-options');
    return google;
  },

  async signInWithGoogle(path) {
    const { origin } = window.location;
    const { url } = await post<{ url: string }>('/auth/sign-in/social', {
      provider: 'google',
      callbackURL: `${origin}${path}`,
      errorCallbackURL: `${origin}/login`,
    });
    window.location.assign(url);
  },

  async signOut() {
    await post('/auth/sign-out');
  },

  async changePassword(currentPassword, newPassword) {
    await post('/auth/change-password', {
      currentPassword,
      newPassword,
      revokeOtherSessions: true,
    });
  },

  async registerPatient({ confirmPassword: _, ...values }) {
    await startSignup('patient', values);
  },

  async registerDoctor(values) {
    const photo = values.photo
      ? await resizePhoto(values.photo).catch(() => {
          throw new AuthError('UNKNOWN', 'The photo could not be read.', {
            photo: 'This photo cannot be read. Choose another one',
          });
        })
      : '';
    const form = new FormData();
    Object.entries(values).forEach(([key, value]) => {
      if (key === 'confirmPassword' || key === 'photo') return;
      if (typeof value === 'string' || typeof value === 'boolean') form.append(key, String(value));
    });
    form.append('photo', photo);
    addDocuments(form, values);
    await startSignup('doctor', form);
  },

  getWaitingSignup,

  async verifyEmail(code) {
    try {
      await askAboutSignup('/register/code', { code });
    } catch (error) {
      // A field of the sign-up form, such as an email that got an account meanwhile, is not on this page.
      if (!(error instanceof AuthError) || error.fieldErrors.code) throw error;
      throw new AuthError(error.code, error.message);
    }
    setWaitingSignup(null);
  },

  async resendCode() {
    await askAboutSignup('/register/code/resend');
    const waiting = getWaitingSignup();
    if (waiting) setWaitingSignup({ ...waiting, sentAt: Date.now() });
  },

  async requestPasswordReset(email) {
    try {
      await request('/auth/request-password-reset', {
        method: 'POST',
        body: { email: email.trim(), redirectTo: `${window.location.origin}/reset-password` },
      });
    } catch (error) {
      if (!(error instanceof ApiError) || error.code !== 'RESET_PASSWORD_DISABLED') {
        throw new AuthError(
          'UNKNOWN',
          error instanceof ApiError && error.status === 0
            ? error.message
            : 'The email could not be requested. Wait a few minutes and try again.',
        );
      }
      return {
        emailSent: false,
        message:
          'MediVault cannot send emails yet, so no reset link was sent. Please contact the administrator.',
      };
    }
    return { emailSent: true, message: '' };
  },

  async resetPassword(token, newPassword) {
    await post('/auth/reset-password', { token, newPassword });
  },

  getDoctorCorrection: () => correction,

  async submitDoctorCorrection(values) {
    const form = new FormData();
    const { cnic, licenseNumber, licenseExpiry } = values;
    Object.entries({ cnic, licenseNumber, licenseExpiry }).forEach(([key, value]) =>
      form.append(key, value),
    );
    addDocuments(form, values);
    await post('/application/documents', form);
    correction = null;
    await post('/auth/sign-out').catch(() => undefined); // nothing else to do until approval
  },

  getRememberedEmail,
};
