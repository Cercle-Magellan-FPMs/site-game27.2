import { getPool } from '../db';
import { randomUUID } from 'node:crypto';
import { AccessError } from '../auth/context';
export async function limit(key: string, max: number, window = 60000) {
  const now = Date.now();
  const r = await getPool().query<{ count: number }>(
    `insert into auth_rate_limit(id,key,count,last_request) values($1,$2,1,$3) on conflict(key) do update set count=case when $3-auth_rate_limit.last_request >= $4 then 1 else auth_rate_limit.count+1 end,last_request=case when $3-auth_rate_limit.last_request >= $4 then $3 else auth_rate_limit.last_request end returning count`,
    [randomUUID(), key, now, window],
  );
  if (r.rows[0].count > max) throw new AccessError('RATE_LIMITED', 429);
}
