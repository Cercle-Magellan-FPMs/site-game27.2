import { ensureNotificationWorker } from './server/participation/notifications';
import { accessible } from './server/cms/service';
import { backendConfig } from './server/config';
import { ContentUnavailableError } from './server/cms/repository';
import { requireUser } from './server/auth/context';
import { defineMiddleware } from 'astro:middleware';
export const onRequest = defineMiddleware(async (context, next) => {
  ensureNotificationWorker();
  if (context.url.pathname === '/')
    return context.redirect(
      context.cookies.get('game-language')?.value === 'en' ? '/en/' : '/fr/',
      302,
    );
  const privatePage = /^\/(fr|en)\/(account|admin|preview)(\/|$)/.test(context.url.pathname);
  const openAccount = /\/account\/(login|signup|verify|forgot|reset|challenge)\/?$/.test(
    context.url.pathname,
  );
  if (privatePage && !openAccount) {
    try {
      context.locals.principal = await requireUser(context.request.headers);
    } catch {
      const lang = context.url.pathname.startsWith('/en/') ? 'en' : 'fr';
      return context.redirect(`/${lang}/account/login/`, 302);
    }
  }
  if (
    /^\/(fr|en)\/admin(?:\/|$)/.test(context.url.pathname) &&
    context.url.searchParams.has('editionId')
  ) {
    try {
      const value = context.url.searchParams.get('editionId')!;
      const access = await accessible(context.locals.principal!);
      if (access.editions.some((e) => e.id === value))
        context.cookies.set('game-admin-edition', value, {
          path: '/',
          httpOnly: true,
          sameSite: 'lax',
          secure: backendConfig().baseUrl.startsWith('https:'),
          maxAge: 31536000,
        });
    } catch {}
  }
  let response: Response;
  try {
    response = await next();
  } catch (e) {
    if (!(e instanceof ContentUnavailableError)) throw e;
    const en = context.url.pathname.startsWith('/en/');
    response = new Response(
      `<!doctype html><html lang="${en ? 'en' : 'fr'}"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${en ? 'Temporarily unavailable' : 'Temporairement indisponible'}</title><main><h1>${en ? 'Content temporarily unavailable' : 'Contenu temporairement indisponible'}</h1><p>${en ? 'Please try again shortly.' : 'Veuillez réessayer dans un instant.'}</p></main></html>`,
      { status: 503, headers: { 'Content-Type': 'text/html; charset=utf-8', 'Retry-After': '60' } },
    );
  }
  if (process.env.APP_ENV === 'staging') response.headers.set('X-Robots-Tag', 'noindex, nofollow');
  response.headers.set('Cache-Control', 'no-store');
  if (privatePage || context.url.pathname.startsWith('/api/')) {
    response.headers.set('Cache-Control', 'private, no-store');
    response.headers.set('X-Robots-Tag', 'noindex, nofollow');
  }
  response.headers.set('X-Content-Type-Options', 'nosniff');
  response.headers.set('Referrer-Policy', 'strict-origin-when-cross-origin');
  if (!response.headers.has('Content-Security-Policy'))
    response.headers.set(
      'Content-Security-Policy',
      "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; font-src 'self'; connect-src 'self'; frame-ancestors 'none'; base-uri 'self'; form-action 'self'",
    );
  if (context.url.pathname.includes('/maquettes/'))
    response.headers.set('X-Robots-Tag', 'noindex, nofollow');
  return response;
});
