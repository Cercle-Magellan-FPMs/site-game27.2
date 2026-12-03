import type { APIRoute } from 'astro';
import { z } from 'zod';
import { requireUser, AccessError } from '../../server/auth/context';
import { backendConfig } from '../../server/config';
import { failure, body } from '../../server/http';
import { limit } from '../../server/services/rate-limit';
import { MAX_AVATAR, replaceAvatar, deleteAvatar, readAvatar } from '../../server/services/avatar';
export const GET: APIRoute = async ({ request, url }) => {
  try {
    await requireUser(request.headers);
    const id = z.uuid().parse(url.searchParams.get('userId'));
    return new Response(new Uint8Array(await readAvatar(id)), {
      headers: {
        'Content-Type': 'image/webp',
        'Cache-Control': 'private, no-store',
        'X-Content-Type-Options': 'nosniff',
        'Content-Security-Policy': "default-src 'none'; sandbox",
      },
    });
  } catch (e) {
    return failure(e);
  }
};
export const POST: APIRoute = async ({ request }) => {
  try {
    if (request.headers.get('origin') !== backendConfig().origin)
      throw new AccessError('INVALID_ORIGIN');
    const actor = await requireUser(request.headers);
    await limit('avatar:' + actor.user.id, 10);
    if (!request.headers.get('content-type')?.startsWith('multipart/form-data;'))
      throw new AccessError('INVALID_CONTENT_TYPE', 415);
    const reader = request.body?.getReader();
    if (!reader) throw new AccessError('INVALID_FILE', 400);
    const parts: Uint8Array[] = [];
    let size = 0;
    while (true) {
      const part = await reader.read();
      if (part.done) break;
      size += part.value.length;
      if (size > MAX_AVATAR + 8192) {
        await reader.cancel();
        throw new AccessError('PAYLOAD_TOO_LARGE', 413);
      }
      parts.push(part.value);
    }
    let form: FormData;
    try {
      form = await new Request(request.url, {
        method: 'POST',
        headers: { 'Content-Type': request.headers.get('content-type')! },
        body: Buffer.concat(parts),
      }).formData();
    } catch {
      throw new AccessError('INVALID_FILE', 400);
    }
    if (
      Array.from(form.keys()).some(
        (k) => !['file', 'x', 'y', 'zoom'].includes(k) || form.getAll(k).length !== 1,
      )
    )
      throw new AccessError('INVALID_INPUT', 400);
    const file = form.get('file');
    if (!(file instanceof File)) throw new AccessError('INVALID_FILE', 400);
    return Response.json(
      await replaceAvatar(actor.user.id, Buffer.from(await file.arrayBuffer()), {
        x: Number(form.get('x') ?? 0.5),
        y: Number(form.get('y') ?? 0.5),
        zoom: Number(form.get('zoom') ?? 1),
      }),
    );
  } catch (e) {
    return failure(e);
  }
};
export const DELETE: APIRoute = async ({ request }) => {
  try {
    z.object({})
      .strict()
      .parse(await body(request));
    const actor = await requireUser(request.headers);
    await limit('avatar:' + actor.user.id, 10);
    await deleteAvatar(actor.user.id);
    return Response.json({ ok: true });
  } catch (e) {
    return failure(e);
  }
};
