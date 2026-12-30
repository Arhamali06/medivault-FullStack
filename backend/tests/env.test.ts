import { describe, expect, it } from 'vitest';
import { migrationUrl, parseDatabaseUrl } from '../src/config/databaseUrl.ts';
import { readEnv } from '../src/config/env.ts';

describe('settings', () => {
  it('names a wrong setting without printing its value', () => {
    const read = () => readEnv({ DATABASE_URL: 'secret-value', BETTER_AUTH_SECRET: 'too-short' });
    expect(read).toThrow('DATABASE_URL');
    expect(read).toThrow('BETTER_AUTH_SECRET');
    expect(read).not.toThrow(/secret-value|too-short/);
  });

  it('refuses a public server without private storage', () => {
    const env = {
      NODE_ENV: 'production',
      DATABASE_URL: 'postgresql://a:b@localhost:5432/x',
      BETTER_AUTH_SECRET: 'x'.repeat(32),
    };
    expect(() => readEnv(env)).toThrow('SUPABASE_SECRET_KEY');
  });

  it('reads an app password with or without the spaces Google shows', () => {
    const env = {
      DATABASE_URL: 'postgresql://a:b@localhost:5432/x',
      BETTER_AUTH_SECRET: 'x'.repeat(32),
      SMTP_USER: 'clinic@example.com',
      SMTP_HOST: '',
    };
    expect(() => readEnv(env)).toThrow('SMTP_PASSWORD');
    expect(readEnv({ ...env, SMTP_PASSWORD: 'abcd efgh ijkl mnop' })).toMatchObject({
      SMTP_PASSWORD: 'abcdefghijklmnop',
      SMTP_HOST: 'smtp.gmail.com',
      SMTP_PORT: 465,
    });
  });

  it('needs both Google keys or none', () => {
    const env = {
      DATABASE_URL: 'postgresql://a:b@localhost:5432/x',
      BETTER_AUTH_SECRET: 'x'.repeat(32),
      GOOGLE_CLIENT_ID: '123-abc.apps.googleusercontent.com',
    };
    expect(() => readEnv(env)).toThrow('GOOGLE_CLIENT_SECRET');
    expect(() => readEnv({ ...env, GOOGLE_CLIENT_ID: 'something-else' })).toThrow(
      'is not a Google client ID',
    );
  });

  it('always uses SSL for a database on another computer', () => {
    const remote = 'postgresql://a:b@db.example.com:5432/postgres?sslmode=disable';
    expect(parseDatabaseUrl(remote)).toEqual({
      url: 'postgresql://a:b@db.example.com:5432/postgres',
      isLocal: false,
    });
    expect(migrationUrl(remote)).toContain('sslmode=require');
    expect(migrationUrl('postgresql://a:b@localhost:5432/x')).not.toContain('ssl');
  });
});
