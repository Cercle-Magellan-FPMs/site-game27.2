import type { APIRoute } from 'astro';
import { z } from 'zod';
import { backendConfig } from '../../../server/config';
import { requireUser, AccessError } from '../../../server/auth/context';
import { failure } from '../../../server/http';
import { captain } from '../../../server/participation/teams';
import { getDb } from '../../../server/db';
import { MAX_UPLOAD } from '../../../server/cms/media';
import { uploadTeamLogo } from '../../../server/participation/team-media';
import { limit } from '../../../server/services/rate-limit';
export const POST: APIRoute = async ({ request, url }) => {
  try {
    if (request.headers.get('origin') !== backendConfig().origin)
      throw new AccessError('INVALID_ORIGIN');
    const actor = await requireUser(request.headers),
      id = z.uuid().parse(url.searchParams.get('id'));
    await captain(getDb(), actor, id);
    await limit('team-logo:' + actor.user.id, 10, 86400000);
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
    await uploadTeamLogo(actor, id, Buffer.from(await file.arrayBuffer()));
    return Response.json({ ok: true });
  } catch (e) {
    return failure(e);
  }
};
