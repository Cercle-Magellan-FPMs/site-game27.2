import { defineMiddleware } from 'astro:middleware';
export const onRequest = defineMiddleware(async (context, next) => {
  if (context.url.pathname === '/')
    return context.redirect(
      context.cookies.get('game-language')?.value === 'en' ? '/en/' : '/fr/',
      302,
    );
  const response = await next();
  response.headers.set('X-Content-Type-Options', 'nosniff');
  response.headers.set('Referrer-Policy', 'strict-origin-when-cross-origin');
  response.headers.set(
    'Content-Security-Policy',
    "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; font-src 'self'; connect-src 'self'; frame-ancestors 'none'; base-uri 'self'; form-action 'none'",
  );
  if (context.url.pathname.includes('/maquettes/'))
    response.headers.set('X-Robots-Tag', 'noindex, nofollow');
  return response;
});
