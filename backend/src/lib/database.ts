import { readFileSync } from 'node:fs';
import { PrismaPg } from '@prisma/adapter-pg';
import { parseDatabaseUrl } from '../config/databaseUrl.ts';
import { PrismaClient } from '../generated/prisma/client.ts';
import { PatientPool } from './pool.ts';

export type Database = PrismaClient;

export interface DatabaseSettings {
  DATABASE_URL: string;
  DATABASE_CA_FILE?: string | undefined;
}

/**
 * One small pool per server: the free Supabase plan allows few connections. They stay open between
 * requests, because a new one needs several trips to the database. A database that is not on
 * this computer is only used over SSL, after checking its certificate.
 */
export function createDatabase({ DATABASE_URL, DATABASE_CA_FILE }: DatabaseSettings): Database {
  const { url, isLocal } = parseDatabaseUrl(DATABASE_URL);
  const ca = !isLocal && DATABASE_CA_FILE ? readFileSync(DATABASE_CA_FILE, 'utf8') : undefined;
  const pool = new PatientPool({
    connectionString: url,
    max: 5,
    min: 2,
    idleTimeoutMillis: 5 * 60_000,
    keepAlive: true,
    connectionTimeoutMillis: 6_000,
    ssl: isLocal ? false : { rejectUnauthorized: true, ...(ca && { ca }) },
  });
  return new PrismaClient({
    // Without the values of a query, so they cannot end up in the log.
    errorFormat: 'minimal',
    adapter: new PrismaPg(pool, { disposeExternalPool: true }),
  });
}
