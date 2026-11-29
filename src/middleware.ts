import { requireUser } from './server/auth/context';
import { defineMiddleware } from 'astro:middleware';
export const onRequest = defineMiddleware(async (context, next) => {
  if (context.url.pathname === '/')
    return context.redirect(
      context.cookies.get('game-language')?.value === 'en' ? '/en/' : '/fr/',
      302,
    );
  const privatePage = /^\/(fr|en)\/(account|admin)(\/|$)/.test(context.url.pathname);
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
  const response = await next();
  if (privatePage || context.url.pathname.startsWith('/api/')) {
    response.headers.set('Cache-Control', 'no-store');
    response.headers.set('X-Robots-Tag', 'noindex, nofollow');
  }
  response.headers.set('X-Content-Type-Options', 'nosniff');
  response.headers.set('Referrer-Policy', 'strict-origin-when-cross-origin');
  response.headers.set(
    'Content-Security-Policy',
    "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; font-src 'self'; connect-src 'self'; frame-ancestors 'none'; base-uri 'self'; form-action 'self'",
  );
  if (context.url.pathname.includes('/maquettes/'))
    response.headers.set('X-Robots-Tag', 'noindex, nofollow');
  return response;
});
