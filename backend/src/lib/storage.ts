import { mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { dirname, resolve, sep } from 'node:path';
import { StorageClient } from '@supabase/storage-js';

/** Medical records and doctors' identity documents are kept apart. */
export const BUCKETS = { records: 'medical-records', documents: 'doctor-documents' } as const;
export type Bucket = (typeof BUCKETS)[keyof typeof BUCKETS];

/**
 * Where files are kept. Only the backend can reach it, and there are no public links: every file goes
 * through a permission check in the API first.
 */
export interface FileStorage {
  save(bucket: Bucket, key: string, content: Buffer, mimeType: string): Promise<void>;
  /** Null when the file is not there. */
  read(bucket: Bucket, key: string): Promise<Buffer | null>;
  remove(bucket: Bucket, keys: string[]): Promise<void>;
}

/** Private buckets of Supabase. The secret key never leaves the backend. */
export function supabaseStorage(url: string, secretKey: string): FileStorage {
  const client = supabaseClient(url, secretKey);
  return {
    async save(bucket, key, content, mimeType) {
      const { error } = await client
        .from(bucket)
        .upload(key, content, { contentType: mimeType, upsert: false, cacheControl: '0' });
      if (error) throw new Error('The storage refused a file.', { cause: error });
    },
    async read(bucket, key) {
      const { data, error } = await client.from(bucket).download(key);
      if (data) return Buffer.from(await data.arrayBuffer());
      const status = Number((error as { status?: unknown }).status);
      if (status === 404 || status === 400) return null;
      throw new Error('The storage could not be read.', { cause: error });
    },
    async remove(bucket, keys) {
      if (!keys.length) return;
      const { error } = await client.from(bucket).remove(keys);
      if (error) throw new Error('The storage could not delete a file.', { cause: error });
    },
  };
}

export const supabaseClient = (url: string, secretKey: string): StorageClient =>
  new StorageClient(`${url.replace(/\/$/, '')}/storage/v1`, {
    apikey: secretKey,
    Authorization: `Bearer ${secretKey}`,
  });

/** A private folder on this computer, for development and tests without Supabase. */
export function folderStorage(folder: string): FileStorage {
  const root = resolve(folder);
  const pathOf = (bucket: Bucket, key: string): string => {
    const path = resolve(root, bucket, key);
    if (!path.startsWith(root + sep)) throw new Error('A file has to stay inside the storage.');
    return path;
  };
  return {
    async save(bucket, key, content) {
      const path = pathOf(bucket, key);
      await mkdir(dirname(path), { recursive: true });
      await writeFile(path, content, { flag: 'wx' });
    },
    async read(bucket, key) {
      try {
        return await readFile(pathOf(bucket, key));
      } catch (error) {
        if ((error as NodeJS.ErrnoException).code === 'ENOENT') return null;
        throw error;
      }
    },
    async remove(bucket, keys) {
      await Promise.all(keys.map((key) => rm(pathOf(bucket, key), { force: true })));
    },
  };
}
