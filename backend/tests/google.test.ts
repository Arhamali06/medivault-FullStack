import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { nameFrom } from '../src/modules/auth/google.ts';
import { FRONTEND, startClinic, visitor, type Clinic } from './helpers.ts';

/** Google itself is played by this test: it answers with whoever `person` is. */
interface Person {
  sub: string;
  email: string;
  email_verified?: boolean;
  name?: string;
}
let person: Person;
const part = (value: object) => Buffer.from(JSON.stringify(value)).toString('base64url');
const idToken = () =>
  `${part({ alg: 'RS256', typ: 'JWT' })}.${part({ email_verified: true, picture: 'https://lh3.example/x', ...person })}.sig`;

let clinic: Clinic;
beforeAll(async () => {
  vi.stubGlobal('fetch', async (input: string | URL | Request) => {
    const url = input instanceof Request ? input.url : String(input);
    if (url !== 'https://oauth2.googleapis.com/token') throw new Error(`Unexpected call: ${url}`);
    return Response.json({
      access_token: 'google-access',
      refresh_token: 'google-refresh',
      id_token: idToken(),
      token_type: 'Bearer',
      expires_in: 3600,
    });
  });
  clinic = await startClinic();
});
afterAll(async () => {
  vi.unstubAllGlobals();
  await clinic.database.$disconnect();
});

const cookiesOf = (headers: Record<string, unknown>) =>
  ((headers['set-cookie'] as string[] | undefined) ?? []).map((item) => item.split(';')[0]);

/** Clicks the button, says yes at Google and comes back. */
async function continueWithGoogle(who: Person) {
  person = who;
  const browser = visitor(clinic.app);
  const start = await browser.post('/api/auth/sign-in/social', {
    provider: 'google',
    callbackURL: `${FRONTEND}/dashboard`,
    errorCallbackURL: `${FRONTEND}/login`,
  });
  expect(start.status).toBe(200);
  const google = new URL(start.body.url);
  browser.useCookie(cookiesOf(start.headers).join('; '));
  const state = google.searchParams.get('state')!;
  const back = await browser.get(`/api/auth/callback/google?code=abc&state=${state}`);
  browser.useCookie(cookiesOf(back.headers).join('; '));
  return { browser, google, location: back.headers.location as string };
}

const HAMZA = { sub: 'google-1', email: 'Hamza.Test@gmail.com', name: 'Hamza Khan 99' };

describe('Continue with Google', () => {
  it('tells the website that it is on', async () => {
    const { body } = await visitor(clinic.app).get('/api/sign-in-options');
    expect(body).toEqual({ google: true });
  });

  it('opens the dashboard of a new patient at once, without a code or a form', async () => {
    const mails = clinic.mailbox.length;
    const { browser, google, location } = await continueWithGoogle(HAMZA);
    expect(google.host).toBe('accounts.google.com');
    expect(google.searchParams.get('scope')?.split(' ').sort()).toEqual([
      'email',
      'openid',
      'profile',
    ]);
    expect(location).toBe(`${FRONTEND}/dashboard`);
    expect(clinic.mailbox).toHaveLength(mails);

    const { body } = await browser.get('/api/clinic');
    expect(body.hasPassword).toBe(false);
    expect(body.profile).toEqual({
      name: 'Hamza Khan',
      email: 'hamza.test@gmail.com',
      phone: '',
      photo: '',
    });
    const user = await clinic.database.user.findUniqueOrThrow({
      where: { email: 'hamza.test@gmail.com' },
      include: { patient: true, accounts: true },
    });
    expect(user).toMatchObject({ role: 'patient', emailVerified: true, image: null });
    expect(user.patient).toMatchObject({ dateOfBirth: null, gender: '' });
    // Nothing that opens the Google account is kept.
    expect(user.accounts).toHaveLength(1);
    expect(user.accounts[0]).toMatchObject({
      providerId: 'google',
      accessToken: null,
      refreshToken: null,
      idToken: null,
    });

    const saved = await browser.patch('/api/account/profile', {
      phone: '03151234567',
      dateOfBirth: '1999-03-04',
      gender: '',
    });
    expect(saved.status).toBe(200);
  });

  it('opens the same account the next time and keeps what the patient changed', async () => {
    const { browser } = await continueWithGoogle({ ...HAMZA, name: 'Another Name' });
    const { body } = await browser.get('/api/clinic');
    expect(body.profile).toMatchObject({ name: 'Hamza Khan', phone: '+92 315 1234567' });
    const joined = await clinic.database.auditLog.count({
      where: { kind: 'PATIENT_REGISTERED', detail: { startsWith: 'Hamza Khan' } },
    });
    expect(joined).toBe(1);
  });

  it('lets the patient add a password with "Forgot password"', async () => {
    const email = 'hamza.test@gmail.com';
    const guest = visitor(clinic.app);
    await guest.post('/api/auth/request-password-reset', {
      email,
      redirectTo: `${FRONTEND}/reset-password`,
    });
    const mail = clinic.mailbox.findLast(({ to }) => to === email)!;
    const token = /reset-password\/([^?\s]+)/.exec(mail.text)![1];
    const reset = await guest.post('/api/auth/reset-password', {
      token,
      newPassword: 'Hamza-pass-1',
    });
    expect(reset.status).toBe(200);
    expect((await guest.signIn(email, 'Hamza-pass-1')).status).toBe(200);
    expect((await guest.get('/api/clinic')).body.hasPassword).toBe(true);
    expect((await continueWithGoogle(HAMZA)).location).toBe(`${FRONTEND}/dashboard`);
  });

  it('is only for patients', async () => {
    for (const email of ['doctor@medivault.com', 'admin@medivault.com']) {
      await clinic.database.user.update({ where: { email }, data: { emailVerified: true } });
      const { browser, location } = await continueWithGoogle({ sub: email, email, name: 'Dr X' });
      expect(location).toBe(
        `${FRONTEND}/login?error=patients_only&error_description=patients_only`,
      );
      expect((await browser.get('/api/me')).status).toBe(401);
    }
    expect(await clinic.database.account.count({ where: { providerId: 'google' } })).toBe(1);
  });

  it('connects to an existing patient only when the address was checked', async () => {
    const email = 'patient@medivault.com';
    const google = { sub: 'google-2', email, name: 'Arham' };
    await clinic.database.user.update({ where: { email }, data: { emailVerified: false } });
    // Somebody else may have made this account before the codes existed.
    expect((await continueWithGoogle(google)).location).toContain('error=account_not_linked');

    await clinic.database.user.update({ where: { email }, data: { emailVerified: true } });
    const { browser, location } = await continueWithGoogle(google);
    expect(location).toBe(`${FRONTEND}/dashboard`);
    expect((await browser.get('/api/clinic')).body).toMatchObject({
      hasPassword: true,
      profile: { email },
    });
  });

  it('refuses an address that Google did not check', async () => {
    const { location } = await continueWithGoogle({
      sub: 'google-3',
      email: 'unchecked@example.com',
      email_verified: false,
    });
    expect(location).toContain('error=email_not_verified');
    expect(await clinic.database.user.count({ where: { email: 'unchecked@example.com' } })).toBe(0);
  });

  it('keeps a suspended patient out', async () => {
    const where = { email: 'hamza.test@gmail.com' };
    await clinic.database.user.update({ where, data: { banned: true } });
    const { browser, location } = await continueWithGoogle(HAMZA);
    expect(location).toContain('/login?error=ACCOUNT_BLOCKED');
    expect((await browser.get('/api/me')).status).toBe(401);
    await clinic.database.user.update({ where, data: { banned: false } });
  });

  it('refuses an answer that belongs to another browser, and a strange page to return to', async () => {
    const browser = visitor(clinic.app);
    const body = { provider: 'google', callbackURL: `${FRONTEND}/dashboard` };
    const start = await browser.post('/api/auth/sign-in/social', body);
    const state = new URL(start.body.url).searchParams.get('state')!;
    const stolen = await visitor(clinic.app).get(
      `/api/auth/callback/google?code=abc&state=${state}`,
    );
    expect(stolen.headers.location).toContain(`${FRONTEND}/login?error=`);
    expect(cookiesOf(stolen.headers).join()).not.toContain('session_token');

    const evil = await browser.post('/api/auth/sign-in/social', {
      ...body,
      callbackURL: 'https://evil.example/',
    });
    expect(evil.status).toBe(403);
  });

  it('makes a name the profile form accepts', () => {
    expect(nameFrom('Ayesha 🌸 Noor')).toBe('Ayesha Noor');
    expect(nameFrom('عائشہ نور')).toBe('عائشہ نور');
    expect(nameFrom('12345')).toBe('New Patient');
    expect(nameFrom(undefined)).toBe('New Patient');
  });
});
