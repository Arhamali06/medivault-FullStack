import { randomUUID } from 'node:crypto';
import { readEnv } from '../src/config/env.ts';
import { BUCKETS, supabaseClient, supabaseStorage } from '../src/lib/storage.ts';

/**
 * npm run setup:storage makes the two private buckets in Supabase and tries them out with a small
 * test file, which is deleted again. It can be run more than once.
 */
const { SUPABASE_URL: url, SUPABASE_SECRET_KEY: key } = readEnv();
if (!url || !key)
  throw new Error('Set SUPABASE_URL and SUPABASE_SECRET_KEY in backend/.env first.');

const client = supabaseClient(url, key);
const storage = supabaseStorage(url, key);
const settings = {
  public: false,
  fileSizeLimit: '10MB',
  allowedMimeTypes: ['application/pdf', 'image/jpeg', 'image/png'],
};

for (const bucket of Object.values(BUCKETS)) {
  const { data: buckets, error: listError } = await client.listBuckets();
  if (listError) throw new Error(`Supabase refused the key: ${listError.message}`);
  const { error } = buckets.some(({ name }) => name === bucket)
    ? await client.updateBucket(bucket, settings)
    : await client.createBucket(bucket, settings);
  if (error) throw new Error(`${bucket}: ${error.message}`);

  const name = `setup-test/${randomUUID()}.pdf`;
  const content = Buffer.from('%PDF-1.4\nsetup test\n%%EOF');
  await storage.save(bucket, name, content, 'application/pdf');
  try {
    if (!(await storage.read(bucket, name))?.equals(content)) {
      throw new Error(`${bucket}: the test file came back different.`);
    }
    const open = await fetch(client.from(bucket).getPublicUrl(name).data.publicUrl);
    if (open.ok) throw new Error(`${bucket}: files can be opened without a key!`);
  } finally {
    await storage.remove(bucket, [name]);
  }
  console.log(`${bucket}: private, and saving, reading and deleting a file works.`);
}
