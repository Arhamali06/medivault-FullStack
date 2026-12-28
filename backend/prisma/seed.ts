import { readEnv } from '../src/config/env.ts';
import { createDatabase } from '../src/lib/database.ts';
import { addSampleData } from './sampleData.ts';

/** Fills an EMPTY database with the sample clinic: npm run db:seed. It never deletes anything. */

// The sample data works with "today", which has to be today in Pakistan wherever this runs.
process.env.TZ = 'Asia/Karachi';

const MIN_PASSWORD = 10;

async function seed(): Promise<void> {
  const env = readEnv();
  const adminPassword = process.env.SEED_ADMIN_PASSWORD ?? '';
  if (adminPassword.length < MIN_PASSWORD) {
    throw new Error(
      `Set SEED_ADMIN_PASSWORD in backend/.env to at least ${MIN_PASSWORD} characters.`,
    );
  }
  const database = createDatabase(env);
  try {
    if ((await database.user.count()) > 0) {
      throw new Error('This database already has people in it, so nothing was added.');
    }
    await addSampleData(database, adminPassword);
    const [people, appointments, records] = await Promise.all([
      database.user.count(),
      database.appointment.count(),
      database.medicalRecord.count(),
    ]);
    console.log(`Added ${people} people, ${appointments} appointments and ${records} records.`);
  } finally {
    await database.$disconnect();
  }
}

seed().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
});
