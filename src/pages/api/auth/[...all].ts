import type { APIRoute } from 'astro';
import { getAuth } from '../../../server/auth';
import { backendEnabled, backendConfig } from '../../../server/config';
import { enforceOrigin, failure } from '../../../server/http';
const allowed = new Set([
  'sign-up/email',
  'sign-in/email',
  'sign-out',
  'get-session',
  'send-verification-email',
  'request-password-reset',
  'reset-password',
  'change-password',
  'change-email',
  'two-factor/enable',
  'two-factor/disable',
  'two-factor/get-totp-uri',
  'two-factor/verify-totp',
  'two-factor/verify-backup-code',
  'two-factor/generate-backup-codes',
]);
export const ALL: APIRoute = async ({ request, params }) => {
  try {
    if (!backendEnabled()) return Response.json({ code: 'SERVICE_UNAVAILABLE' }, { status: 503 });
    if (!allowed.has(params.all || '') && params.all !== 'confirm-email')
      return Response.json({ code: 'NOT_FOUND' }, { status: 404 });
    if (!['GET', 'POST'].includes(request.method)) return new Response(null, { status: 405 });
    let input: Record<string, unknown> = {};
    if (request.method === 'POST') {
      enforceOrigin(request);
      const raw = await request.clone().text();
      if (raw.length > 16384) return Response.json({ code: 'INVALID_INPUT' }, { status: 413 });
      try {
        input = JSON.parse(raw);
      } catch {
        return Response.json({ code: 'INVALID_INPUT' }, { status: 400 });
      }
      if (
        params.all === 'sign-up/email' &&
        (input.confirmPassword !== input.password ||
          input.role ||
          input.twoFactorEnabled ||
          input.disabledAt)
      )
        return Response.json({ code: 'INVALID_INPUT' }, { status: 400 });
    }
    if (params.all === 'confirm-email') {
      if (request.method !== 'POST' || typeof input.token !== 'string')
        return Response.json({ code: 'INVALID_TOKEN' }, { status: 400 });
      const url = new URL('/api/auth/verify-email', backendConfig().origin);
      url.searchParams.set('token', input.token);
      const response = await getAuth().handler(
        new Request(url, { method: 'GET', headers: request.headers }),
      );
      const headers = new Headers(response.headers);
      headers.delete('content-length');
      headers.delete('location');
      headers.set('Content-Type', 'application/json');
      return new Response(JSON.stringify(response.ok ? { ok: true } : { code: 'INVALID_TOKEN' }), {
        status: response.ok ? 200 : 400,
        headers,
      });
    }
    const response = await getAuth().handler(request);
    if (
      ['request-password-reset', 'send-verification-email'].includes(params.all || '') &&
      response.status !== 429
    ) {
      return Response.json({ ok: true });
    }
    if (!response.ok && response.headers.get('content-type')?.includes('application/json')) {
      const data = await response.json();
      const headers = new Headers(response.headers);
      headers.delete('content-length');
      return new Response(JSON.stringify({ code: data.code || 'AUTH_FAILED' }), {
        status: response.status,
        headers,
      });
    }
    return response;
  } catch (e) {
    return failure(e);
  }
};
