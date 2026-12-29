import pg from 'pg';

type Connected = (
  error: Error | undefined,
  client: pg.PoolClient | undefined,
  release: (error?: boolean | Error) => void,
) => void;

/** The network lost the new connection. Nothing was sent yet, so trying again is always safe. */
const isLost = (error: unknown): boolean =>
  error instanceof Error &&
  (/^Connection terminated/.test(error.message) ||
    ['ECONNRESET', 'ETIMEDOUT'].includes((error as NodeJS.ErrnoException).code ?? ''));

/** A pool that makes a second attempt when a new connection gets stuck on the way. */
export class PatientPool extends pg.Pool {
  override connect(): Promise<pg.PoolClient>;
  override connect(callback: Connected): void;
  override connect(callback?: Connected): Promise<pg.PoolClient> | void {
    const client = super.connect().catch((error: unknown) => {
      if (isLost(error)) return super.connect();
      throw error;
    });
    if (!callback) return client;
    client.then(
      (found) => callback(undefined, found, found.release.bind(found)),
      (error: Error) => callback(error, undefined, () => undefined),
    );
  }
}
