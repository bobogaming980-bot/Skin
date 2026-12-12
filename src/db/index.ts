import { drizzle } from 'drizzle-orm/node-postgres';
import { Pool } from 'pg';
import * as schema from './schema.ts';

declare global {
  var _postgresPool: Pool | undefined;
}

export const createPool = () => {
  if (!global._postgresPool) {
    const sqlHost = process.env['SQL_HOST'];
    const isUnixSocket = Boolean(sqlHost && sqlHost.startsWith('/'));
    const sqlPort = process.env['SQL_PORT'] ? Number(process.env['SQL_PORT']) : undefined;
    const useSsl = process.env['SQL_SSL'] === 'true';

    global._postgresPool = new Pool({
      host: sqlHost,
      port: !isUnixSocket && sqlPort ? sqlPort : undefined,
      user: process.env['SQL_USER'],
      password: process.env['SQL_PASSWORD'],
      database: process.env['SQL_DB_NAME'],
      ssl: useSsl ? { rejectUnauthorized: false } : undefined,
      max: 10,
      idleTimeoutMillis: 5000,
      connectionTimeoutMillis: 15000,
      allowExitOnIdle: true,
    });

    global._postgresPool.on('error', (err) => {
      const msg = err instanceof Error ? err.message : String(err);
      // Cloud SQL scale-to-zero / proxy idle disconnects are recovered automatically by pg.Pool on the next query.
      console.warn('Idle SQL pool client closed (will reconnect on next request):', msg);
    });
  }
  return global._postgresPool;
};

const pool = createPool();
export const db = drizzle(pool, { schema });
