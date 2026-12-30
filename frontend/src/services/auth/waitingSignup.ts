import type { WaitingSignup } from '../../types/auth';
import { readJson, removeKey, writeJson } from '../../utils/storage';

/** The sign-up whose code is still needed. Kept, so closing the page before typing the code does no harm. */
const KEY = 'medivault.waitingSignup';

export const getWaitingSignup = (): WaitingSignup | null => readJson<WaitingSignup | null>('local', KEY, null);

export function setWaitingSignup(signup: WaitingSignup | null): void {
  if (signup) writeJson('local', KEY, signup);
  else removeKey('local', KEY);
}
