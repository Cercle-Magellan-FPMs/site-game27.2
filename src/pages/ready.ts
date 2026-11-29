import type { APIRoute } from 'astro';
import { getPool } from '../server/db';
import { mailReady } from '../server/notifications/readiness';
export const GET: APIRoute = async () => {
  try {
    const r = await getPool().query(
      "select to_regclass('public.app_user') is not null as migrated",
    );
    if (!r.rows[0].migrated || !(await mailReady())) throw new Error();
    return Response.json({ status: 'ready' });
  } catch {
    return Response.json({ status: 'unavailable' }, { status: 503 });
  }
};
