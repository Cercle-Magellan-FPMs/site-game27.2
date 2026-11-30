import { enforceOrigin } from '../http';
import { AccessError } from '../auth/context';
export async function cmsBody(request: Request) {
  enforceOrigin(request);
  const reader = request.body?.getReader();
  if (!reader) throw new AccessError('INVALID_INPUT', 400);
  let size = 0;
  const chunks: Uint8Array[] = [];
  while (true) {
    const p = await reader.read();
    if (p.done) break;
    size += p.value.length;
    if (size > 262144) {
      await reader.cancel();
      throw new AccessError('PAYLOAD_TOO_LARGE', 413);
    }
    chunks.push(p.value);
  }
  try {
    return JSON.parse(Buffer.concat(chunks).toString('utf8'));
  } catch {
    throw new AccessError('INVALID_INPUT', 400);
  }
}
