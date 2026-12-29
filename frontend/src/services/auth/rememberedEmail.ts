import { readJson, removeKey, writeJson } from '../../utils/storage';

/** "Remember me" fills in the email address. The session itself is a cookie scripts cannot read. */
const REMEMBER_KEY = 'medivault.rememberedEmail';

export const getRememberedEmail = (): string => readJson<string>('local', REMEMBER_KEY, '');

export function setRememberedEmail(email: string | null): void {
  if (email) writeJson('local', REMEMBER_KEY, email);
  else removeKey('local', REMEMBER_KEY);
}
