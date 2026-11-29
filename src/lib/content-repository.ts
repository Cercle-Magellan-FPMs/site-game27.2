import { game27, tournaments, type Edition, type Tournament } from '../content/editions';
export interface ContentRepository {
  getFeaturedEdition(): Promise<Edition | undefined>;
  getEdition(slug: string): Promise<Edition | undefined>;
  listArchivedEditions(): Promise<Edition[]>;
  listTournaments(editionId: string): Promise<Tournament[]>;
  getTournament(editionId: string, slug: string): Promise<Tournament | undefined>;
}
export function createContentRepository(
  editions: Edition[],
  entries: Tournament[],
): ContentRepository {
  const visible = (id: string) => editions.some((e) => e.id === id && e.status !== 'draft');
  return {
    async getFeaturedEdition() {
      return editions.find((e) => e.featured && e.status !== 'draft');
    },
    async getEdition(slug) {
      return editions.find((e) => e.slug === slug && e.status !== 'draft');
    },
    async listArchivedEditions() {
      return editions.filter((e) => e.status === 'archived');
    },
    async listTournaments(editionId) {
      return visible(editionId)
        ? entries.filter((t) => t.editionId === editionId && t.status === 'published')
        : [];
    },
    async getTournament(editionId, slug) {
      return visible(editionId)
        ? entries.find(
            (t) => t.editionId === editionId && t.slug === slug && t.status === 'published',
          )
        : undefined;
    },
  };
}
export const contentRepository = createContentRepository([game27], tournaments);
export { eventState } from '../../public/scripts/event-state.js';
export type Translation = { fr: string; en?: string };
export function translatedContent(content: Translation, lang: 'fr' | 'en') {
  return {
    text: content[lang] || content.fr,
    missing: !content[lang],
    language: content[lang] ? lang : 'fr',
  };
}
