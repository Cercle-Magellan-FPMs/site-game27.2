import type { APIRoute } from 'astro';
import { z } from 'zod';
import { eq } from 'drizzle-orm';
import { requireUser, AccessError } from '../../../../server/auth/context';
import { authorize } from '../../../../server/services/permissions';
import { getDb } from '../../../../server/db';
import * as s from '../../../../server/db/schema';
import { failure } from '../../../../server/http';
export const GET: APIRoute = async ({ request, params }) => {
  try {
    const p = await requireUser(request.headers);
    const [type, raw, ...extra] = (params.resource || '').split('/');
    if (extra.length) throw new AccessError('NOT_FOUND', 404);
    const id = z.uuid().parse(raw);
    const db = getDb();
    if (type === 'tournament') {
      const [t] = await db.select().from(s.tournament).where(eq(s.tournament.id, id));
      if (!t) throw new AccessError('NOT_FOUND', 404);
      await authorize(p, 'tournament.read', { editionId: t.editionId, tournamentId: t.id });
      return Response.json(t);
    }
    if (type === 'edition') {
      await authorize(p, 'admin.read', { editionId: id });
      const [e] = await db.select().from(s.edition).where(eq(s.edition.id, id));
      if (!e) throw new AccessError('NOT_FOUND', 404);
      return Response.json(e);
    }
    throw new AccessError('NOT_FOUND', 404);
  } catch (e) {
    return failure(e);
  }
};
