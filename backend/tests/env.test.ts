import { describe, expect, it } from 'vitest';
import { migrationUrl, parseDatabaseUrl } from '../src/config/databaseUrl.ts';
import { readEnv } from '../src/config/env.ts';

describe('settings', () => {
  it('names a wrong setting without printing its value', () => {
    const read = () => readEnv({ DATABASE_URL: 'secret-value' });
    expect(read).toThrow('DATABASE_URL');
    expect(read).not.toThrow('secret-value');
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
