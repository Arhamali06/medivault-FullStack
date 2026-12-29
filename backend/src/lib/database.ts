import { readFileSync } from 'node:fs';
import { PrismaPg } from '@prisma/adapter-pg';
import { parseDatabaseUrl } from '../config/databaseUrl.ts';
import { PrismaClient } from '../generated/prisma/client.ts';

export type Database = PrismaClient;

export interface DatabaseSettings {
  DATABASE_URL: string;
  DATABASE_CA_FILE?: string | undefined;
}

/**
 * One small pool per server: the free Supabase plan allows few connections. A database that is not on
 * this computer is only used over SSL, after checking its certificate.
 */
export function createDatabase({ DATABASE_URL, DATABASE_CA_FILE }: DatabaseSettings): Database {
  const { url, isLocal } = parseDatabaseUrl(DATABASE_URL);
  const ca = !isLocal && DATABASE_CA_FILE ? readFileSync(DATABASE_CA_FILE, 'utf8') : undefined;
  return new PrismaClient({
    // Without the values of a query, so they cannot end up in the log.
    errorFormat: 'minimal',
    adapter: new PrismaPg({
      connectionString: url,
      max: 5,
      connectionTimeoutMillis: 10_000,
      ssl: isLocal ? false : { rejectUnauthorized: true, ...(ca && { ca }) },
    }),
  });
}
