import { DOCUMENTS } from '../../config/doctorDocuments';
import type { DoctorCorrection, DocumentValues, User } from '../../types/auth';
import { resizePhoto } from '../../utils/resizePhoto';
import { ApiError, request, type RequestOptions } from '../api';
import { AuthError, type AuthErrorCode } from './authError';
import type { AuthService } from './authService';
import { getRememberedEmail, setRememberedEmail } from './rememberedEmail';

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
};

/** Asks the server; what goes wrong becomes an AuthError, which the forms understand. */
async function ask<T = unknown>(path: string, options?: RequestOptions): Promise<T> {
  try {
    return await request<T>(path, options);
  } catch (error) {
    if (!(error instanceof ApiError)) throw error;
    const known = KNOWN[error.code];
    const message =
      error.status === 429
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
    await post('/register/patient', values);
    return {
      accountCreated: true,
      email: values.email.trim(),
      message: 'You can now sign in with your email and password.',
    };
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
    await post('/register/doctor', form);
    return {
      accountCreated: true,
      email: values.email.trim(),
      message:
        'Your application and documents were sent to the administrator. You can sign in once it is approved.',
    };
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
