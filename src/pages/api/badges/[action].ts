import type { APIRoute } from 'astro';
import { z } from 'zod';
import { requireUser, AccessError } from '../../../server/auth/context';
import { cmsBody } from '../../../server/cms/http';
import { failure } from '../../../server/http';
import * as badges from '../../../server/badges/service';
const json = (value: unknown) =>
  Response.json(value, { headers: { 'Cache-Control': 'private, no-store' } });
export const GET: APIRoute = async ({ request, params, url }) => {
  try {
    const actor = await requireUser(request.headers);
    if (params.action === 'templates')
      return json(
        await badges.templates(
          actor,
          z.uuid().parse(url.searchParams.get('editionId')),
          z
            .uuid()
            .optional()
            .parse(url.searchParams.get('tournamentId') || undefined),
        ),
      );
    throw new AccessError('NOT_FOUND', 404);
  } catch (error) {
    const response = failure(error);
    response.headers.set('Cache-Control', 'private, no-store');
    return response;
  }
};
export const POST: APIRoute = async ({ request, params }) => {
  try {
    const actor = await requireUser(request.headers),
      body = await cmsBody(request);
    if (params.action === 'teams') return json(await badges.badgeTeams(actor, body));
    if (params.action === 'delete') return json(await badges.deleteTemplate(actor, body));
    if (params.action === 'save') return json(await badges.saveTemplate(actor, body));
    if (params.action === 'selection') return json(await badges.badgeSelection(actor, body));
    if (params.action === 'sample' || params.action === 'export') {
      const output = await (params.action === 'sample'
        ? badges.sampleBadges(actor, body)
        : badges.exportBadges(actor, body));
      return new Response(new Uint8Array(output.bytes), {
        headers: {
          'Content-Type': 'application/pdf',
          'Content-Disposition': `attachment; filename="game-badges-${params.action}.pdf"`,
          'Cache-Control': 'private, no-store',
          'X-Content-Type-Options': 'nosniff',
          'Content-Security-Policy': "sandbox; default-src 'none'",
          'X-Badge-Pages': String(output.pages),
          'X-Badge-Count': String(output.count),
          'X-Badge-Warnings': output.warnings.join(','),
        },
      });
    }
    throw new AccessError('NOT_FOUND', 404);
  } catch (error) {
    if (
      error instanceof Error &&
      [
        'BADGE_CONTENT_OVERFLOW',
        'BADGE_LAYOUT_INVALID',
        'BADGE_BATCH_LIMIT',
        'BADGE_UNSUPPORTED_CHARACTERS',
      ].includes(error.message)
    )
      return Response.json(
        { code: error.message },
        { status: 422, headers: { 'Cache-Control': 'private, no-store' } },
      );
    const response = failure(error);
    response.headers.set('Cache-Control', 'private, no-store');
    return response;
  }
};
