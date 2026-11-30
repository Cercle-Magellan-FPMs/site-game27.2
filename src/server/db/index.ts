import { Pool } from 'pg';
import { drizzle } from 'drizzle-orm/node-postgres';
import * as schema from './schema';
import { backendConfig } from '../config';
let pool: Pool | undefined;
export function getPool() {
  if (!pool) {
    const c = backendConfig();
    pool = new Pool({
      connectionString: c.databaseUrl,
      max: c.poolMax,
      idleTimeoutMillis: 30000,
      connectionTimeoutMillis: 5000,
    });
    pool.on('error', () => console.error('Database connection unavailable'));
  }
  return pool;
}
export const getDb = () => drizzle(getPool(), { schema });
export async function closePool() {
  await pool?.end();
  pool = undefined;
}

export type DbTransaction = Parameters<Parameters<ReturnType<typeof getDb>['transaction']>[0]>[0];
