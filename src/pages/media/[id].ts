import type { APIRoute } from 'astro';
import { z } from 'zod';
import { readMedia } from '../../server/cms/media';
import { requireUser } from '../../server/auth/context';
export const GET: APIRoute = async ({ request, params, url }) => {
  try {
    let actor;
    try {
      actor = await requireUser(request.headers);
    } catch {}
    const file = await readMedia(
      z.uuid().parse(params.id),
      actor,
      url.searchParams.get('thumbnail') === '1',
    );
    return new Response(new Uint8Array(file.bytes), {
      headers: {
        'Content-Type': file.mime,
        'Cache-Control': 'private, no-store',
        'X-Content-Type-Options': 'nosniff',
        'Content-Security-Policy': "sandbox; default-src 'none'",
        ...(file.mime === 'application/pdf'
          ? { 'Content-Disposition': `attachment; filename="document-${params.id}.pdf"` }
          : {}),
      },
    });
  } catch {
    return new Response(null, { status: 404 });
  }
};
