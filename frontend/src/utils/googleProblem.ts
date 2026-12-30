/** Why Google sent somebody back to the Login page. Only known codes: anybody can write an address. */
const PROBLEMS: Record<string, string> = {
  access_denied: 'You cancelled the sign-in with Google.',
  patients_only:
    'Google sign-in is only for patients. Please sign in with your email address and password.',
  account_not_linked:
    'You already have a MediVault account with this email address. Please sign in with your password. If you reset it once with “Forgot Password?”, Google will work too.',
  email_not_verified: 'Google has not verified this email address, so it cannot be used here.',
  ACCOUNT_BLOCKED: 'Your account has been suspended. Please contact the MediVault administrator.',
};

export const googleProblem = (code: string | null): string =>
  !code ? '' : (PROBLEMS[code] ?? 'The sign-in with Google did not work. Please try again.');
