import { createContext, useCallback, useEffect, useMemo, useState, type ReactNode } from 'react';
import { DashboardSkeleton } from '../components/DashboardSkeleton';
import { FullPageStatus } from '../components/FullPageStatus';
import { roleOfPath } from '../routes/paths';
import { authService, type AuthService } from '../services/auth';
import { OFFLINE } from '../services/api';
import { onSessionEnd } from '../services/clinic/clinicStore';
import type { LoginValues, User } from '../types/auth';

type Passed = Omit<AuthService, 'getCurrentUser' | 'signIn' | 'signOut'>;

export interface AuthContextValue extends Passed {
  user: User | null;
  /** Why somebody is on the Login screen again, such as a suspended account. */
  notice: string;
  login: (values: LoginValues) => Promise<User>;
  logout: () => Promise<void>;
}

export const AuthContext = createContext<AuthContextValue | null>(null);

/** Holds the signed-in user. Who that is, is decided by the server (see services/auth). */
export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [notice, setNotice] = useState('');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    // The server ended the session, so there is nothing left to sign out from.
    onSessionEnd((message) => {
      setNotice(message);
      setUser(null);
    });
    authService
      .getCurrentUser()
      .then((found) => active && setUser(found))
      .catch(() => active && setNotice(OFFLINE))
      .finally(() => active && setLoading(false));
    return () => {
      active = false;
    };
  }, []);

  const login = useCallback(async (values: LoginValues) => {
    const signedIn = await authService.signIn(values);
    setNotice('');
    setUser(signedIn);
    return signedIn;
  }, []);

  const logout = useCallback(async () => {
    try {
      await authService.signOut();
      setNotice('');
    } catch {
      setNotice(
        'MediVault could not be reached, so you may still be signed in on this device. Open this page again when you are online and log out.',
      );
    }
    setUser(null);
  }, []);

  const value = useMemo<AuthContextValue>(
    () => ({
      user,
      notice,
      login,
      logout,
      hasGoogle: authService.hasGoogle,
      signInWithGoogle: authService.signInWithGoogle,
      changePassword: authService.changePassword,
      registerPatient: authService.registerPatient,
      registerDoctor: authService.registerDoctor,
      getWaitingSignup: authService.getWaitingSignup,
      verifyEmail: authService.verifyEmail,
      resendCode: authService.resendCode,
      requestPasswordReset: authService.requestPasswordReset,
      resetPassword: authService.resetPassword,
      getDoctorCorrection: authService.getDoctorCorrection,
      submitDoctorCorrection: authService.submitDoctorCorrection,
      getRememberedEmail: authService.getRememberedEmail,
    }),
    [user, notice, login, logout],
  );

  if (loading) {
    const role = roleOfPath(window.location.pathname);
    return role ? <DashboardSkeleton role={role} /> : <FullPageStatus text="Loading MediVault…" />;
  }
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
