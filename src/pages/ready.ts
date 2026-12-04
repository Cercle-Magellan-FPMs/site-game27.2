import type { APIRoute } from 'astro';
import { getPool } from '../server/db';
import { storageReady } from '../server/cms/storage';
import { mailReady } from '../server/notifications/readiness';
export const GET: APIRoute = async () => {
  try {
    const r = await getPool().query(
      "select to_regclass('public.food_reservation_event') is not null and to_regclass('public.food_media') is not null and to_regclass('public.check_in_event') is not null and exists(select 1 from information_schema.columns where table_schema='public' and table_name='badge_template' and column_name='logo_media_id') as migrated",
    );
    if (!r.rows[0].migrated || !(await storageReady()) || !(await mailReady())) throw new Error();
    return Response.json({ status: 'ready' });
  } catch {
    return Response.json({ status: 'unavailable' }, { status: 503 });
  }
};
