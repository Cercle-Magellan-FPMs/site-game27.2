import { z } from 'zod';
const bilingual = z.object({ fr: z.string().min(1), en: z.string().min(1) });
export const editionSchema = z
  .object({
    id: z.string(),
    slug: z.string().regex(/^[a-z0-9-]+$/),
    name: z.string(),
    year: z.number().int(),
    start: z.iso.datetime({ offset: true }),
    end: z.iso.datetime({ offset: true }),
    timezone: z.literal('Europe/Brussels'),
    venue: bilingual,
    address: z.string(),
    status: z.enum(['draft', 'published', 'ongoing', 'finished', 'archived']),
    featured: z.boolean(),
    priceCents: z.number().int().nonnegative().nullable(),
    poster: z.string(),
  })
  .refine((e) => Date.parse(e.start) < Date.parse(e.end), 'Invalid event dates');
export type Edition = z.infer<typeof editionSchema>;
export const game27 = editionSchema.parse({
  id: 'edition-game-27',
  slug: 'game-27',
  name: 'GAME 27',
  year: 2027,
  start: '2027-03-05T18:00:00+01:00',
  end: '2027-03-07T17:00:00+01:00',
  timezone: 'Europe/Brussels',
  venue: { fr: 'Grands Amphithéâtres de l’UMONS', en: 'UMONS Grands Amphithéâtres' },
  address: '8, avenue du Champ de Mars, 7000 Mons, Belgique',
  status: 'published',
  featured: true,
  priceCents: null,
  poster: '/images/game27-poster.webp',
});
export const tournamentSchema = z.object({
  id: z.string(),
  editionId: z.string(),
  slug: z.string(),
  name: z.string(),
  format: bilingual,
  description: bilingual,
  confirmed: z.boolean(),
  status: z.enum(['draft', 'published']),
  maxEntries: z.number().int().positive().nullable(),
});
export type Tournament = z.infer<typeof tournamentSchema>;
export const tournaments: Tournament[] = [
  {
    id: 't-lol-27',
    editionId: game27.id,
    slug: 'league-of-legends',
    name: 'League of Legends',
    format: { fr: 'Équipes · 5 contre 5', en: 'Teams · 5 vs 5' },
    description: {
      fr: 'Le tournoi principal du GAME. Formez votre équipe et retrouvez-vous sur la Faille de l’invocateur.',
      en: 'The main GAME tournament. Gather your team and meet on Summoner’s Rift.',
    },
    confirmed: true,
    status: 'published',
    maxEntries: 12,
  },
  {
    id: 't-smash-27',
    editionId: game27.id,
    slug: 'super-smash-bros',
    name: 'Super Smash Bros. Ultimate',
    format: { fr: 'Solo · 1 contre 1', en: 'Solo · 1 vs 1' },
    description: {
      fr: 'Des duels le samedi : venez rencontrer la communauté et défendre votre place dans l’arène.',
      en: 'Saturday duels: meet the community and take your place in the arena.',
    },
    confirmed: true,
    status: 'published',
    maxEntries: null,
  },
  {
    id: 't-cs-27',
    editionId: game27.id,
    slug: 'counter-strike',
    name: 'Counter-Strike',
    format: { fr: 'Format à annoncer', en: 'Format to be announced' },
    description: {
      fr: 'Ce tournoi est en attente de confirmation. Ses modalités seront publiées après validation.',
      en: 'This tournament is awaiting confirmation. Details will be published once approved.',
    },
    confirmed: false,
    status: 'published',
    maxEntries: null,
  },
].map((x) => tournamentSchema.parse(x));
// Sources: user brief (dates/location), existing GAME site (tournaments, 2026-11-29).
