import type { APIRoute } from 'astro';
import { z } from 'zod';
import { backendConfig } from '../../../server/config';
import { requireUser, AccessError } from '../../../server/auth/context';
import { failure } from '../../../server/http';
import { MAX_UPLOAD } from '../../../server/cms/media';
import { foodPermit } from '../../../server/catering/common';
import { foodPhotos, uploadFoodPhoto } from '../../../server/catering/media';
import { limit } from '../../../server/services/rate-limit';
export const GET: APIRoute = async ({ request, url }) => {
  try {
    return Response.json(
      await foodPhotos(
        await requireUser(request.headers),
        z.uuid().parse(url.searchParams.get('editionId')),
        z
          .uuid()
          .optional()
          .parse(url.searchParams.get('productId') || undefined),
      ),
      { headers: { 'Cache-Control': 'private, no-store' } },
    );
  } catch (error) {
    return failure(error);
  }
};
export const POST: APIRoute = async ({ request, url }) => {
  try {
    if (request.headers.get('origin') !== backendConfig().origin)
      throw new AccessError('INVALID_ORIGIN');
    const actor = await requireUser(request.headers),
      editionId = z.uuid().parse(url.searchParams.get('editionId')),
      productId = z.uuid().parse(url.searchParams.get('productId'));
    await foodPermit(actor, 'food.configure', editionId, true);
    await limit('food-upload:' + actor.user.id, 10);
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
    const form = await new Request(request.url, {
      method: 'POST',
      headers: { 'Content-Type': request.headers.get('content-type') || '' },
      body: Buffer.concat(chunks),
    }).formData();
    const file = form.get('file');
    if (!(file instanceof File)) throw new AccessError('INVALID_FILE', 400);
    return Response.json(
      await uploadFoodPhoto(actor, {
        editionId,
        productId,
        alt: { fr: String(form.get('altFr') || ''), en: String(form.get('altEn') || '') },
        bytes: Buffer.from(await file.arrayBuffer()),
      }),
      { headers: { 'Cache-Control': 'private, no-store' } },
    );
  } catch (error) {
    return failure(error);
  }
};
