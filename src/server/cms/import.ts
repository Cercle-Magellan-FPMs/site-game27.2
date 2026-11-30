import sharp from 'sharp';
import { localStorage } from './storage';
import { randomUUID } from 'node:crypto';
import { game27, tournaments } from '../../content/editions';
import { pages } from '../../content/pages';
import { baseRoles, resourceIds } from '../db/resource-ids';
import * as s from '../db/schema';
import { getDb } from '../db';
import { ensureTournamentRole } from '../services/permissions';
import { cmsPermissions, creatorRole, ZERO, syncReferences, type Tx } from './service';
import { editionInput, tournamentInput, itemInput } from './model';
const pair = (fr: string, en: string) => ({ fr, en });
export async function importCms(tx: Tx) {
  for (const id of cmsPermissions)
    await tx.insert(s.permission).values({ id, description: id }).onConflictDoNothing();
  await tx
    .insert(s.roleDefinition)
    .values({ id: creatorRole, name: 'edition-creator', scope: 'platform', administrative: true })
    .onConflictDoNothing();
  await tx
    .insert(s.rolePermission)
    .values({ roleId: creatorRole, permissionId: 'edition.create' })
    .onConflictDoNothing();
  for (const permissionId of cmsPermissions) {
    await tx
      .insert(s.rolePermission)
      .values({ roleId: baseRoles.superadmin, permissionId })
      .onConflictDoNothing();
    if (permissionId !== 'edition.create')
      await tx
        .insert(s.rolePermission)
        .values({ roleId: baseRoles.comitee, permissionId })
        .onConflictDoNothing();
  }
  const known = await tx.select().from(s.tournament);
  for (const t of known) await ensureTournamentRole(t.id, tx);
  const marker = await tx
    .insert(s.cmsImport)
    .values({ key: 'phase3-initial-v1' })
    .onConflictDoNothing()
    .returning();
  if (!marker.length) return;
  const eid = resourceIds['edition-game-27'];
  await tx
    .insert(s.siteSettings)
    .values({ id: 1, featuredEditionId: eid, mailEditionId: eid })
    .onConflictDoNothing();
  const poster = '27000000-0000-4000-8000-000000000031',
    logo = '27000000-0000-4000-8000-000000000032';
  const posterBytes = await localStorage.get('builtin:game27-poster.webp'),
    logoBytes = await localStorage.get('builtin:game-logo.svg');
  const posterMeta = await sharp(posterBytes).metadata(),
    logoMeta = await sharp(logoBytes).metadata();
  await tx
    .insert(s.mediaAsset)
    .values([
      {
        id: poster,
        editionId: eid,
        key: 'builtin:game27-poster.webp',
        mime: 'image/webp',
        size: posterBytes.length,
        width: posterMeta.width,
        height: posterMeta.height,
        alt: pair('Affiche officielle GAME 27', 'Official GAME 27 poster'),
        category: 'poster',
        public: true,
        approved: true,
        rightsReference: 'Official poster supplied by the event organiser',
      },
      {
        id: logo,
        editionId: eid,
        key: 'builtin:game-logo.svg',
        mime: 'image/svg+xml',
        size: logoBytes.length,
        width: logoMeta.width,
        height: logoMeta.height,
        alt: pair('Logo du GAME', 'GAME logo'),
        category: 'logo',
        public: true,
        approved: true,
        rightsReference: 'Existing official GAME logo',
      },
    ])
    .onConflictDoNothing();
  const { id: _id, status: _status, featured: _featured, ...initial } = game27;
  const data = editionInput.parse({
    ...initial,
    description: pair(
      'La LAN party annuelle du Cercle Magellan à Mons.',
      'Cercle Magellan’s annual LAN party in Mons.',
    ),
    poster: '/media/' + poster,
    logo: '/media/' + logo,
    contactEmail: 'FPMs.Magellan@umons.ac.be',
    discord: 'https://discord.gg/mDAS3zDqFe',
    heroTitle: pair('PRESS START.', 'PRESS START.'),
    heroLead: pair(
      'Ton setup. Ton équipe. Tout un week-end à jouer.',
      'Your setup. Your team. A whole weekend to play.',
    ),
    heroDescription: pair(
      'Le GAME revient à Mons pour sa 27e édition. Compétition ou jeu libre, retrouve la communauté et fais partie de l’aventure.',
      'GAME returns to Mons for its 27th edition. Compete or play for fun, meet the community and join the adventure.',
    ),
    freeplayTitle: pair('Juste envie de jouer ?', 'Just here to play?'),
    freeplayText: pair(
      'Minecraft, zone libre, consoles et animations : le GAME se vit aussi en dehors des tournois. Viens avec tes amis, ton matériel et ta bonne humeur.',
      'Minecraft, free play, consoles and activities: there’s more to GAME than tournaments. Bring your friends, your setup and your enthusiasm.',
    ),
    communityTitle: pair('Une LAN. Toute une communauté.', 'One LAN. A whole community.'),
    communityText: pages['a-propos'].blocks[1].text,
  });
  const insert = async (
    id: string,
    kind: string,
    key: string,
    value: Record<string, unknown>,
    tournamentId?: string,
    order = 0,
  ) => {
    const [row] = await tx
      .insert(s.cmsResource)
      .values({
        id,
        editionId: eid,
        tournamentId,
        kind,
        key,
        draft: value,
        published: value,
        state: 'published',
        publishedRevision: 1,
        order,
      })
      .onConflictDoNothing()
      .returning();
    if (row) await syncReferences(tx, row, value, value);
    return row;
  };
  await insert(eid, 'edition', game27.id, data);
  await tx
    .insert(s.cmsRoute)
    .values({ kind: 'edition', scopeId: ZERO, slug: game27.slug, resourceId: eid })
    .onConflictDoNothing();
  for (const t of tournaments) {
    const id = resourceIds[t.id as keyof typeof resourceIds];
    const value = tournamentInput.parse({
      name: t.name,
      slug: t.slug,
      game: t.name,
      description: t.description,
      format: t.format,
      confirmed: t.confirmed,
      maxEntries: t.maxEntries,
      mode: t.slug === 'league-of-legends' ? 'team' : 'individual',
      minPlayers: t.slug === 'league-of-legends' ? 5 : 1,
      maxPlayers: t.slug === 'league-of-legends' ? 5 : 1,
      schedule:
        t.slug === 'super-smash-bros'
          ? pair('Samedi · heure à annoncer', 'Saturday · time to be announced')
          : pair('', ''),
    });
    await insert(id, 'tournament', t.id, value, id);
    await tx
      .insert(s.cmsRoute)
      .values({ kind: 'tournament', scopeId: eid, slug: t.slug, resourceId: id })
      .onConflictDoNothing();
  }
  for (const [key, p] of Object.entries(pages))
    await insert(
      randomUUID(),
      'page',
      key,
      itemInput.parse({
        title: p.title,
        description: p.intro,
        blocks: key === 'activites' ? [] : p.blocks.map((b, i) => ({ id: String(i + 1), ...b })),
      }),
    );
  for (const [i, b] of pages.activites.blocks.entries())
    await insert(
      randomUUID(),
      'activity',
      'initial-' + i,
      itemInput.parse({ title: b.title, description: b.text }),
      undefined,
      i,
    );
  const faq = [
    [
      'Faut-il être étudiant pour venir ?',
      'Do I have to be a student?',
      'Non, le GAME est ouvert à tous, étudiants ou non. Les conditions détaillées de participation seront publiées après validation.',
      'No, GAME welcomes students and non-students. Detailed participation conditions will be published after approval.',
    ],
    [
      'Dois-je participer à un tournoi ?',
      'Do I have to enter a tournament?',
      'Non. Le jeu libre, Minecraft et les consoles font aussi partie du GAME.',
      'No. Free play, Minecraft and consoles are also part of GAME.',
    ],
    [
      'Faut-il apporter son matériel ?',
      'Should I bring my equipment?',
      'Oui, apportez votre matériel de jeu et de quoi dormir sur place. Les consignes détaillées sont à annoncer.',
      'Yes, bring your gaming setup and what you need to sleep on site. Detailed instructions are to be announced.',
    ],
    [
      'Quel est le prix ?',
      'How much does it cost?',
      'Le tarif et les modalités de paiement sont à annoncer. Aucun paiement n’est disponible sur ce site.',
      'The price and payment arrangements are to be announced. No payments are available on this website.',
    ],
    [
      'Comment s’inscrire ?',
      'How do I register?',
      'Les inscriptions de cette plateforme ne sont pas encore ouvertes. Les modalités seront annoncées ici et sur les canaux officiels.',
      'Registration on this platform is not open yet. Details will be announced here and on the official channels.',
    ],
  ];
  await insert(
    randomUUID(),
    'page',
    'faq',
    itemInput.parse({
      title: pair('FAQ', 'FAQ'),
      description: pair('Vos questions.', 'Your questions.'),
      blocks: faq.map((q, i) => ({
        id: String(i),
        title: pair(q[0], q[1]),
        text: pair(q[2], q[3]),
      })),
    }),
  );
}
export const importInitialCms = () => getDb().transaction(importCms);
