import 'dotenv/config';
import { defineConfig } from 'prisma/config';
import { migrationUrl } from './src/config/databaseUrl.ts';

const address = process.env.DATABASE_URL;

export default defineConfig({
  schema: 'prisma/schema.prisma',
  migrations: { path: 'prisma/migrations' },
  // Empty while only the client is generated, which needs no database.
  datasource: { url: address ? migrationUrl(address) : '' },
});
