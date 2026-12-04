import type { APIRoute } from 'astro';
import { postgresContentRepository as repo, publicRows } from '../server/cms/repository';
export const GET: APIRoute = async ({ url }) => {
  const editions = await publicRows('edition'),
    paths: string[] = [];
  for (const lang of ['fr', 'en']) {
    paths.push(`/${lang}/`, `/${lang}/restauration/`);
    for (const e of editions) {
      const slug = String(e.published?.slug);
      paths.push(`/${lang}/editions/${slug}/`);
      for (const page of await publicRows('page', e.id))
        paths.push(`/${lang}/editions/${slug}/${page.key}/`);
      for (const section of [
        'programme',
        'activites',
        'partenaires',
        'resultats',
        'annonces',
        'galerie',
      ])
        paths.push(`/${lang}/editions/${slug}/${section}/`);
      for (const t of await repo.listTournaments(e.id))
        paths.push(`/${lang}/editions/${slug}/tournois/${t.slug}/`);
    }
    const featured = await repo.getFeaturedEdition();
    if (featured)
      for (const page of await publicRows('page', featured.id)) paths.push(`/${lang}/${page.key}/`);
  }
  const xml = (value: string) =>
    value.replace(
      /[<>&"']/g,
      (c) => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', '"': '&quot;', "'": '&apos;' })[c]!,
    );
  return new Response(
    `<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${paths.map((p) => `<url><loc>${xml(new URL(p, url.origin).toString())}</loc></url>`).join('')}</urlset>`,
    { headers: { 'Content-Type': 'application/xml; charset=utf-8' } },
  );
};
