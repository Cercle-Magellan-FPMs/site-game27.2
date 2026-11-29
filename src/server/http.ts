import { z } from 'zod';
import { backendConfig } from './config';
import { AccessError } from './auth/context';
export function enforceOrigin(request: Request) {
  if (request.headers.get('origin') !== backendConfig().origin)
    throw new AccessError('INVALID_ORIGIN');
  if (!request.headers.get('content-type')?.startsWith('application/json'))
    throw new AccessError('INVALID_CONTENT_TYPE', 415);
}
export async function body(request: Request) {
  enforceOrigin(request);
  const text = await request.text();
  if (text.length > 16384) throw new AccessError('PAYLOAD_TOO_LARGE', 413);
  try {
    return JSON.parse(text);
  } catch {
    throw new AccessError('INVALID_INPUT', 400);
  }
}
export function failure(error: unknown) {
  if (error instanceof AccessError)
    return Response.json({ code: error.code }, { status: error.status });
  if (error instanceof z.ZodError || (error instanceof Error && error.message === 'INVALID_PHONE'))
    return Response.json(
      { code: error instanceof z.ZodError ? 'INVALID_INPUT' : 'INVALID_PHONE' },
      { status: 400 },
    );
  console.error('Backend operation failed');
  return Response.json({ code: 'SERVICE_UNAVAILABLE' }, { status: 503 });
}
