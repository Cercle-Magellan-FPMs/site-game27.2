import type { APIRoute } from 'astro';
import { requireUser } from '../../server/auth/context';
import { failure } from '../../server/http';
import { searchPlayers } from '../../server/services/players';
export const GET: APIRoute = async ({ request, url }) => {
  try {
    return Response.json({
      players: await searchPlayers(await requireUser(request.headers), url.searchParams.get('q')),
    });
  } catch (e) {
    return failure(e);
  }
};
