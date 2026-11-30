import type { APIRoute } from 'astro';
import { z } from 'zod';
import { backendConfig } from '../../../server/config';
import { requireUser, AccessError } from '../../../server/auth/context';
import { failure } from '../../../server/http';
import { MAX_UPLOAD, permitMedia, uploadMedia } from '../../../server/cms/media';
import { limit } from '../../../server/services/rate-limit';
export const POST: APIRoute = async ({ request, url }) => {
  try {
    if (request.headers.get('origin') !== backendConfig().origin)
      throw new AccessError('INVALID_ORIGIN');
    const actor = await requireUser(request.headers);
    const editionId = z.uuid().parse(url.searchParams.get('editionId')),
      tournamentId = z
        .uuid()
        .optional()
        .parse(url.searchParams.get('tournamentId') || undefined);
    await permitMedia(actor, editionId, tournamentId);
    await limit('upload:' + actor.user.id, 10);
    const reader = request.body?.getReader();
    if (!reader) throw new AccessError('INVALID_FILE', 400);
    const chunks: Uint8Array[] = [];
    let size = 0;
    while (true) {
      const part = await reader.read();
      if (part.done) break;
      size += part.value.length;
      if (size > MAX_UPLOAD + 64000) {
        await reader.cancel();
        throw new AccessError('PAYLOAD_TOO_LARGE', 413);
      }
      chunks.push(part.value);
    }
    const bytes = Buffer.concat(chunks);
    const form = await new Request(request.url, {
      method: 'POST',
      headers: { 'Content-Type': request.headers.get('content-type') || '' },
      body: bytes,
    }).formData();
    const file = form.get('file');
    if (!(file instanceof File)) throw new AccessError('INVALID_FILE', 400);
    return Response.json(
      await uploadMedia(actor, {
        editionId,
        tournamentId,
        alt: { fr: String(form.get('altFr') || ''), en: String(form.get('altEn') || '') },
        category: String(form.get('category') || ''),
        bytes: Buffer.from(await file.arrayBuffer()),
      }),
    );
  } catch (e) {
    return failure(e);
  }
};

import { getCms } from './[action]';
export const GET: APIRoute = (context) =>
  getCms({ request: context.request, url: context.url, params: { action: 'media' } });
