import { describe, it, expect } from 'vitest';
import { contentRepository, eventState, translatedContent } from '../src/lib/content-repository';
import { editionSchema, game27 } from '../src/content/editions';
import { pages } from '../src/content/pages';
describe('publication and edition isolation', () => {
  it('does not resolve unknown editions or cross-edition tournaments', async () => {
    expect(await contentRepository.getEdition('game-26')).toBeUndefined();
    expect(await contentRepository.listTournaments('other-edition')).toEqual([]);
    expect(
      await contentRepository.getTournament('other-edition', 'league-of-legends'),
    ).toBeUndefined();
  });
  it('keeps the official closing time and rejects reversed dates', () => {
    expect(new Date(game27.end).toISOString()).toBe('2027-03-07T16:00:00.000Z');
    expect(
      editionSchema.safeParse({ ...game27, start: game27.end, end: game27.start }).success,
    ).toBe(false);
  });
  it('switches countdown at exact event boundaries', () => {
    const start = Date.parse(game27.start),
      end = Date.parse(game27.end);
    expect(eventState(start - 1, game27.start, game27.end)).toBe('upcoming');
    expect(eventState(start, game27.start, game27.end)).toBe('ongoing');
    expect(eventState(end, game27.start, game27.end)).toBe('finished');
  });
  it('represents an absent English translation explicitly', () => {
    expect(translatedContent({ fr: 'Texte' }, 'en')).toEqual({
      text: 'Texte',
      missing: true,
      language: 'fr',
    });
  });
  it('ships bilingual informational content without blanks', () => {
    for (const page of Object.values(pages)) {
      for (const locale of ['fr', 'en'] as const) {
        expect(page.title[locale].trim()).not.toBe('');
        expect(page.intro[locale].trim()).not.toBe('');
        for (const block of page.blocks) {
          expect(block.title[locale].trim()).not.toBe('');
          expect(block.text[locale].trim()).not.toBe('');
        }
      }
    }
  });
});
import { photoSchema } from '../src/content/media';
it('rejects photos without explicit publication permission', () => {
  expect(
    photoSchema.safeParse({
      id: 'sample',
      editionId: game27.id,
      src: '/images/sample.webp',
      alt: { fr: 'Exemple', en: 'Example' },
    }).success,
  ).toBe(false);
});
import { createContentRepository } from '../src/lib/content-repository';
import { tournaments } from '../src/content/editions';
it('supports a second edition and hides draft parents and tournaments', async () => {
  const draft = {
    ...game27,
    id: 'draft-edition',
    slug: 'draft',
    featured: false,
    status: 'draft' as const,
  };
  const archived = {
    ...game27,
    id: 'archive-edition',
    slug: 'archive',
    featured: false,
    status: 'archived' as const,
  };
  const repo = createContentRepository(
    [game27, draft, archived],
    [
      ...tournaments,
      { ...tournaments[0], id: 'draft-tournament', slug: 'hidden', status: 'draft' },
      { ...tournaments[0], editionId: draft.id, id: 'hidden-parent' },
      { ...tournaments[0], editionId: archived.id, id: 'archive-tournament' },
    ],
  );
  expect((await repo.getEdition('archive'))?.id).toBe(archived.id);
  expect(await repo.getEdition('draft')).toBeUndefined();
  expect(await repo.listTournaments(draft.id)).toEqual([]);
  expect(await repo.getTournament(game27.id, 'hidden')).toBeUndefined();
  expect((await repo.listArchivedEditions()).map((e) => e.id)).toEqual([archived.id]);
  expect((await repo.listTournaments(archived.id)).map((t) => t.id)).toEqual([
    'archive-tournament',
  ]);
});
