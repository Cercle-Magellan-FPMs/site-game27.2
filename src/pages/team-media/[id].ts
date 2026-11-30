import type { APIRoute } from 'astro';
import { z } from 'zod';
import { requireUser } from '../../server/auth/context';
import { readTeamLogo } from '../../server/participation/team-media';
export const GET: APIRoute = async ({ request, params, url }) => {
  try {
    const actor = await requireUser(request.headers),
      bytes = await readTeamLogo(
        actor,
        z.uuid().parse(params.id),
        url.searchParams.get('thumbnail') === '1',
      );
    return new Response(new Uint8Array(bytes), {
      headers: {
        'Content-Type': 'image/webp',
        'Cache-Control': 'private, no-store',
        'Content-Security-Policy': "sandbox; default-src 'none'",
        'X-Content-Type-Options': 'nosniff',
      },
    });
  } catch {
    return new Response(null, { status: 404 });
  }
};
