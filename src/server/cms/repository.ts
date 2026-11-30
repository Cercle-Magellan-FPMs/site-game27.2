import { and, eq, isNull, inArray } from 'drizzle-orm';
import { getDb } from '../db';
import * as s from '../db/schema';
import { ZERO } from './service';
import type { Edition, Tournament } from '../../content/editions';
import { editionInput, tournamentInput, itemInput } from './model';
import type { z } from 'zod';
export class ContentUnavailableError extends Error {
  constructor() {
    super('CONTENT_UNAVAILABLE');
  }
}
export type PublicEdition = Edition & z.infer<typeof editionInput> & { legacyId: string };
export type PublicTournament = Tournament & z.infer<typeof tournamentInput> & { legacyId: string };
export async function cmsRead<T>(read: () => Promise<T>): Promise<T> {
  try {
    return await read();
  } catch (e) {
    if (e instanceof ContentUnavailableError) throw e;
    throw new ContentUnavailableError();
  }
}
export async function publicRows(kind: string, editionId?: string) {
  return cmsRead(() =>
    getDb()
      .select()
      .from(s.cmsResource)
      .where(
        and(
          eq(s.cmsResource.kind, kind),
          inArray(s.cmsResource.state, ['published', 'archived']),
          isNull(s.cmsResource.deletedAt),
          ...(editionId ? [eq(s.cmsResource.editionId, editionId)] : []),
        ),
      )
      .orderBy(s.cmsResource.order, s.cmsResource.key),
  );
}
async function editionById(id: string) {
  const rows = await publicRows('edition', id);
  return rows[0] ? asEdition(rows[0]) : undefined;
}
function asEdition(row: typeof s.cmsResource.$inferSelect) {
  return {
    ...row.published,
    id: row.id,
    legacyId: row.key,
    status: row.state === 'archived' ? 'archived' : 'published',
    featured: false,
  } as PublicEdition;
}
function asTournament(row: typeof s.cmsResource.$inferSelect) {
  return {
    ...row.published,
    id: row.id,
    editionId: row.editionId,
    legacyId: row.key,
    status: 'published',
  } as PublicTournament;
}
export const postgresContentRepository = {
  async getFeaturedEdition() {
    return cmsRead(async () => {
      const [settings] = await getDb()
        .select()
        .from(s.siteSettings)
        .where(eq(s.siteSettings.id, 1));
      if (!settings?.featuredEditionId) return undefined;
      const e = await editionById(settings.featuredEditionId);
      return e ? { ...e, featured: true } : undefined;
    });
  },
  async getEdition(slug: string) {
    return cmsRead(async () => {
      const [route] = await getDb()
        .select()
        .from(s.cmsRoute)
        .where(
          and(
            eq(s.cmsRoute.kind, 'edition'),
            eq(s.cmsRoute.scopeId, ZERO),
            eq(s.cmsRoute.slug, slug),
          ),
        );
      return route ? editionById(route.resourceId) : undefined;
    });
  },
  async listArchivedEditions() {
    return (await publicRows('edition')).filter((r) => r.state === 'archived').map(asEdition);
  },
  async listTournaments(editionId: string) {
    if (!(await editionById(editionId))) return [];
    return (await publicRows('tournament', editionId))
      .filter((r) => r.published && r.published.visible !== false)
      .map(asTournament);
  },
  async getTournament(editionId: string, slug: string) {
    return cmsRead(async () => {
      if (!(await editionById(editionId))) return undefined;
      const [route] = await getDb()
        .select()
        .from(s.cmsRoute)
        .where(
          and(
            eq(s.cmsRoute.kind, 'tournament'),
            eq(s.cmsRoute.scopeId, editionId),
            eq(s.cmsRoute.slug, slug),
          ),
        );
      if (!route) return undefined;
      return (await this.listTournaments(editionId)).find((t) => t.id === route.resourceId);
    });
  },
  async getPage(key: string, lang: 'fr' | 'en', editionId?: string) {
    const e = editionId ? await editionById(editionId) : await this.getFeaturedEdition();
    if (!e) return undefined;
    const row = (await publicRows('page', e.id)).find((r) => r.key === key);
    if (!row?.published) return undefined;
    const d = itemInput.parse(row.published);
    const choose = (p: { fr: string; en?: string }) => p[lang] || p.fr;
    return {
      title: choose(d.title),
      intro: choose(d.description),
      image: d.image,
      documents: d.documents,
      mediaIds: d.mediaIds,
      blocks: d.blocks.map((b) => ({ title: choose(b.title), text: choose(b.text) })),
      missing:
        lang === 'en' &&
        [d.title, d.description, ...d.blocks.flatMap((b) => [b.title, b.text])].some(
          (p) => p.fr && !p.en,
        ),
    };
  },
  async items(kind: string, editionId: string) {
    if (!(await editionById(editionId))) return [];
    const rows = await publicRows(kind, editionId);
    const ts = await this.listTournaments(editionId);
    return rows
      .filter((r) => !r.tournamentId || ts.some((t) => t.id === r.tournamentId))
      .map((r) => ({ id: r.id, tournamentId: r.tournamentId, ...itemInput.parse(r.published) }));
  },
  async photos(editionId: string) {
    return cmsRead(async () => {
      if (!(await editionById(editionId))) return [];
      const ts = await this.listTournaments(editionId);
      return (
        await getDb()
          .select({
            id: s.mediaAsset.id,
            alt: s.mediaAsset.alt,
            tournamentId: s.mediaAsset.tournamentId,
          })
          .from(s.mediaAsset)
          .where(
            and(
              eq(s.mediaAsset.editionId, editionId),
              eq(s.mediaAsset.category, 'photo'),
              eq(s.mediaAsset.public, true),
              eq(s.mediaAsset.approved, true),
            ),
          )
      ).filter((m) => !m.tournamentId || ts.some((t) => t.id === m.tournamentId));
    });
  },
};
