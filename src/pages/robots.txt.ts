import type { APIRoute } from 'astro';
export const GET: APIRoute = ({ url }) =>
  new Response(
    process.env.APP_ENV === 'staging'
      ? 'User-agent: *\nDisallow: /\n'
      : `User-agent: *\nDisallow: /fr/admin/\nDisallow: /en/admin/\nDisallow: /api/\nDisallow: /media/\nDisallow: /fr/preview/\nDisallow: /en/preview/\nSitemap: ${url.origin}/sitemap.xml\n`,
    { headers: { 'Content-Type': 'text/plain; charset=utf-8' } },
  );
