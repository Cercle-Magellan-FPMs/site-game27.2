import type { APIRoute } from 'astro';
export const GET: APIRoute = () =>
  new Response('User-agent: *\nDisallow: /fr/maquettes/\nDisallow: /en/maquettes/\n', {
    headers: { 'Content-Type': 'text/plain; charset=utf-8' },
  });
