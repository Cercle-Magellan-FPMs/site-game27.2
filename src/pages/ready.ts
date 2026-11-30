import type { APIRoute } from 'astro';
import { getPool } from '../server/db';
import { storageReady } from '../server/cms/storage';
import { mailReady } from '../server/notifications/readiness';
export const GET: APIRoute = async () => {
  try {
    const r = await getPool().query(
      "select to_regclass('public.notification_outbox') is not null as migrated",
    );
    if (!r.rows[0].migrated || !(await storageReady()) || !(await mailReady())) throw new Error();
    return Response.json({ status: 'ready' });
  } catch {
    return Response.json({ status: 'unavailable' }, { status: 503 });
  }
};
