const LOCAL_HOSTS = ['localhost', '127.0.0.1', '[::1]'];

/** The address without SSL settings, and whether the database runs on this computer. */
export function parseDatabaseUrl(value: string): { url: string; isLocal: boolean } {
  const url = new URL(value);
  for (const name of [...url.searchParams.keys()]) {
    if (name.startsWith('ssl')) url.searchParams.delete(name);
  }
  return { url: url.toString(), isLocal: LOCAL_HOSTS.includes(url.hostname) };
}

/** For the Prisma command line, which reads its SSL settings from the address. */
export function migrationUrl(value: string): string {
  const { url, isLocal } = parseDatabaseUrl(value);
  if (isLocal) return url;
  const secure = new URL(url);
  secure.searchParams.set('sslmode', 'require');
  return secure.toString();
}
