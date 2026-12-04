import { and, eq, inArray, isNull, or, ilike, sql, asc } from 'drizzle-orm';
import { z } from 'zod';
import sharp from 'sharp';
import { getDb, type DbTransaction } from '../db';
import * as s from '../db/schema';
import { AccessError, requireRecent, type Principal } from '../auth/context';
import { authorize } from '../services/permissions';
import { userScopeFilter } from '../services/user-scope';
import { limit } from '../services/rate-limit';
import { localStorage } from '../cms/storage';
import { ticketTokenForBadge } from '../finance/ticketing';
import { badgeConfig, templateData, selectionInput, exportInput } from './model';
import { renderBadges, type BadgePerson } from './pdf';
export const badgeGate = () => process.env.BADGE_EXPORTS_ENABLED === 'true';
let exporting = false;
export async function badgePermit(
  actor: Principal,
  permission: string,
  editionId: string,
  tournamentId?: string,
) {
  await authorize(actor, permission, { editionId, tournamentId });
  const [edition] = await getDb().select().from(s.edition).where(eq(s.edition.id, editionId));
  if (!edition) throw new AccessError('NOT_FOUND', 404);
  if (tournamentId) {
    const [t] = await getDb()
      .select({ id: s.tournament.id })
      .from(s.tournament)
      .where(and(eq(s.tournament.id, tournamentId), eq(s.tournament.editionId, editionId)));
    if (!t) throw new AccessError('INVALID_SCOPE', 400);
  }
  return edition;
}
async function record(
  tx: DbTransaction,
  actor: Principal,
  action: string,
  editionId: string,
  id: string,
  details?: { count: number; pages: number },
  tournamentId?: string,
) {
  await tx.insert(s.auditEvent).values({
    actorId: actor.user.id,
    action,
    editionId,
    resourceId: id,
    tournamentId,
    reason: details ? `count=${details.count};pages=${details.pages}` : null,
  });
}
export async function templates(actor: Principal, editionId: string, tournamentId?: string) {
  await badgePermit(actor, 'badge.read', editionId, tournamentId);
  return {
    rows: await getDb()
      .select()
      .from(s.badgeTemplate)
      .where(eq(s.badgeTemplate.editionId, editionId))
      .orderBy(asc(s.badgeTemplate.name))
      .limit(100),
    operatorEnabled: badgeGate(),
  };
}
export async function saveTemplate(actor: Principal, input: unknown) {
  const d = z
    .object({
      editionId: z.uuid(),
      id: z.uuid().optional(),
      revision: z.number().int().min(0).optional(),
      data: templateData,
    })
    .strict()
    .parse(input);
  requireRecent(actor);
  await badgePermit(actor, 'badge.manage', d.editionId);
  await limit('badge-template:' + actor.user.id, 20);
  if (d.data.config.logoMediaId) {
    const [m] = await getDb()
      .select()
      .from(s.mediaAsset)
      .where(eq(s.mediaAsset.id, d.data.config.logoMediaId));
    if (
      !m ||
      m.editionId !== d.editionId ||
      m.tournamentId ||
      m.category === 'proof' ||
      !m.mime.startsWith('image/')
    )
      throw new AccessError('INVALID_MEDIA', 400);
  }
  return getDb().transaction(async (tx) => {
    let row;
    if (d.id) {
      const [old] = await tx
        .select()
        .from(s.badgeTemplate)
        .where(and(eq(s.badgeTemplate.id, d.id), eq(s.badgeTemplate.editionId, d.editionId)))
        .for('update');
      if (!old) throw new AccessError('NOT_FOUND', 404);
      if (old.revision !== d.revision) throw new AccessError('CONFLICT', 409);
      [row] = await tx
        .update(s.badgeTemplate)
        .set({
          ...d.data,
          logoMediaId: d.data.config.logoMediaId,
          revision: old.revision + 1,
          updatedAt: new Date(),
        })
        .where(eq(s.badgeTemplate.id, d.id))
        .returning();
    } else
      [row] = await tx
        .insert(s.badgeTemplate)
        .values({ editionId: d.editionId, ...d.data, logoMediaId: d.data.config.logoMediaId })
        .returning();
    await record(tx, actor, 'badge.template-saved', d.editionId, row.id);
    return row;
  });
}
export async function badgeSelection(actor: Principal, input: unknown) {
  const d = selectionInput.parse(input),
    db = getDb();
  await badgePermit(actor, 'badge.read', d.editionId, d.tournamentId);
  await limit('badge-search:' + actor.user.id, 30);
  if (d.teamId) {
    const [team] = await db
      .select({ id: s.team.id })
      .from(s.team)
      .where(
        and(
          eq(s.team.id, d.teamId),
          eq(s.team.editionId, d.editionId),
          d.tournamentId
            ? sql`exists(select 1 from tournament_entry bt where bt.team_id=${s.team.id} and bt.tournament_id=${d.tournamentId})`
            : undefined,
        ),
      );
    if (!team) throw new AccessError('INVALID_SCOPE', 400);
  }
  const pattern = '%' + d.q.replace(/[\\%_]/g, '\\$&') + '%';
  const filter = and(
    userScopeFilter(d.editionId, d.tournamentId),
    isNull(s.user.disabledAt),
    eq(s.user.emailVerified, true),
    d.state ? eq(s.eventRegistration.state, d.state) : undefined,
    d.q ? or(ilike(s.profile.nickname, pattern), ilike(s.profile.username, pattern)) : undefined,
    d.teamId
      ? sql`exists(select 1 from team_membership bm where bm.team_id=${d.teamId} and bm.user_id=${s.user.id} and bm.left_at is null)`
      : undefined,
  );
  return db.transaction(
    async (tx) => {
      const [{ total }] = await tx
        .select({ total: sql<number>`count(*)::int` })
        .from(s.user)
        .leftJoin(s.profile, eq(s.profile.userId, s.user.id))
        .leftJoin(
          s.eventRegistration,
          and(
            eq(s.eventRegistration.userId, s.user.id),
            eq(s.eventRegistration.editionId, d.editionId),
          ),
        )
        .where(filter);
      const rows = await tx
        .select({
          id: s.user.id,
          nickname: s.profile.nickname,
          username: s.profile.username,
          state: s.eventRegistration.state,
          hasAvatar: sql<boolean>`${s.profile.avatarKey} is not null`,
        })
        .from(s.user)
        .leftJoin(s.profile, eq(s.profile.userId, s.user.id))
        .leftJoin(
          s.eventRegistration,
          and(
            eq(s.eventRegistration.userId, s.user.id),
            eq(s.eventRegistration.editionId, d.editionId),
          ),
        )
        .where(filter)
        .orderBy(asc(s.profile.username), asc(s.user.id))
        .limit(25)
        .offset((d.page - 1) * 25);
      return {
        rows: rows.map(({ hasAvatar, ...row }) => ({
          ...row,
          avatarUrl: hasAvatar
            ? '/api/avatar?userId=' + encodeURIComponent(row.id)
            : '/images/avatar-default.svg',
        })),
        total,
        page: d.page,
      };
    },
    { isolationLevel: 'repeatable read', accessMode: 'read only' },
  );
}
async function logo(id: string | null, editionId: string) {
  if (!id) return undefined;
  const [m] = await getDb().select().from(s.mediaAsset).where(eq(s.mediaAsset.id, id));
  if (
    !m ||
    m.editionId !== editionId ||
    !m.mime.startsWith('image/') ||
    m.category === 'proof' ||
    m.tournamentId
  )
    throw new AccessError('INVALID_MEDIA', 400);
  if (!m.approved || !m.public) throw new AccessError('MEDIA_RIGHTS_REQUIRED', 409);
  try {
    return await sharp(await localStorage.get(m.key))
      .rotate()
      .resize({ width: 512, height: 512, fit: 'inside', withoutEnlargement: true })
      .png()
      .toBuffer();
  } catch {
    return undefined;
  }
}
async function badgeAvatar(key: string) {
  try {
    return await sharp(await localStorage.get(key), { limitInputPixels: 65536, failOn: 'warning' })
      .resize(256, 256, { fit: 'cover' })
      .png()
      .toBuffer();
  } catch {
    return undefined;
  }
}
export async function sampleBadges(actor: Principal, input: unknown) {
  const d = z
    .object({
      editionId: z.uuid(),
      tournamentId: z.uuid().optional(),
      config: badgeConfig,
      language: z.enum(['fr', 'en']),
      mode: z.enum(['sheet', 'individual']).default('sheet'),
    })
    .strict()
    .parse(input);
  const edition = await badgePermit(actor, 'badge.read', d.editionId, d.tournamentId);
  await limit('badge-sample:' + actor.user.id, 10);
  // Preview contains fictional identities only and never reads tickets or participant data.
  return renderBadges({
    config: d.config,
    edition: { name: edition.name, dates: dates(edition, d.language) },
    people: [
      {
        id: 'sample',
        nickname: d.language === 'fr' ? 'Joueur de demonstration' : 'Sample player',
        username: 'game_fixture',
        tournaments: ['Tournoi / Tournament'],
        team: 'Equipe / Team',
        names: 'Fictional Example',
        ...(d.config.includeQr ? { qrToken: 'DEMO-NO-ADMISSION' } : {}),
      },
    ],
    language: d.language,
    mode: d.mode,
    sample: true,
  });
}
function dates(edition: typeof s.edition.$inferSelect, lang: 'fr' | 'en') {
  const format = new Intl.DateTimeFormat(lang === 'fr' ? 'fr-BE' : 'en-GB', {
    timeZone: edition.timezone,
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
  return format.format(edition.startsAt) + ' - ' + format.format(edition.endsAt);
}
export async function exportBadges(actor: Principal, input: unknown) {
  const d = exportInput.parse(input),
    db = getDb();
  const [template] = await db
    .select()
    .from(s.badgeTemplate)
    .where(eq(s.badgeTemplate.id, d.templateId));
  if (!template) throw new AccessError('NOT_FOUND', 404);
  const edition = await badgePermit(actor, 'badge.export', template.editionId, d.tournamentId);
  requireRecent(actor);
  if (!badgeGate() || !template.enabled) throw new AccessError('BADGE_EXPORTS_DISABLED', 409);
  const config = badgeConfig.parse(template.config);
  if (config.includeNames)
    await authorize(actor, 'badge.names', { editionId: edition.id, tournamentId: d.tournamentId });
  if (config.includeQr)
    await authorize(actor, 'badge.qr', { editionId: edition.id, tournamentId: d.tournamentId });
  await limit('badge-export:' + actor.user.id, 5, 60000);
  if (exporting) throw new AccessError('BADGE_BUSY', 429);
  exporting = true;
  try {
    const ids = [...new Set(d.userIds)];
    const people = await db.transaction(
      async (tx) => {
        const rows = await tx
          .select({
            id: s.user.id,
            nickname: s.profile.nickname,
            username: s.profile.username,
            avatarKey: s.profile.avatarKey,
            firstName: config.includeNames ? s.user.firstName : sql<string>`''`,
            lastName: config.includeNames ? s.user.lastName : sql<string>`''`,
          })
          .from(s.user)
          .leftJoin(s.profile, eq(s.profile.userId, s.user.id))
          .where(
            and(
              inArray(s.user.id, ids),
              userScopeFilter(edition.id, d.tournamentId),
              isNull(s.user.disabledAt),
              eq(s.user.emailVerified, true),
            ),
          );
        if (rows.length !== ids.length) throw new AccessError('INVALID_BADGE_SELECTION', 403);
        const output: BadgePerson[] = [];
        for (const row of rows) {
          const entries = await tx
            .select({ name: s.tournament.name, teamName: s.team.name })
            .from(s.entryPlayer)
            .innerJoin(s.tournamentEntry, eq(s.tournamentEntry.id, s.entryPlayer.entryId))
            .innerJoin(s.tournament, eq(s.tournament.id, s.tournamentEntry.tournamentId))
            .leftJoin(s.team, eq(s.team.id, s.tournamentEntry.teamId))
            .where(
              and(
                eq(s.entryPlayer.userId, row.id),
                eq(s.entryPlayer.editionId, edition.id),
                isNull(s.entryPlayer.withdrawnAt),
                eq(s.tournamentEntry.state, 'accepted'),
                d.tournamentId ? eq(s.tournament.id, d.tournamentId) : undefined,
              ),
            );
          // Individual tournament entries have their own account reference.
          const solo = await tx
            .select({ name: s.tournament.name })
            .from(s.tournamentEntry)
            .innerJoin(s.tournament, eq(s.tournament.id, s.tournamentEntry.tournamentId))
            .where(
              and(
                eq(s.tournamentEntry.individualUserId, row.id),
                eq(s.tournamentEntry.editionId, edition.id),
                eq(s.tournamentEntry.state, 'accepted'),
                d.tournamentId ? eq(s.tournament.id, d.tournamentId) : undefined,
              ),
            );
          output.push({
            id: row.id,
            nickname: row.nickname || row.username || 'GAME',
            username: row.username,
            names: config.includeNames
              ? [row.firstName, row.lastName].filter(Boolean).join(' ')
              : undefined,
            team: [...new Set(entries.map((e) => e.teamName).filter(Boolean))].join(' / '),
            tournaments: [...new Set([...entries, ...solo].map((e) => e.name))],
            ...(config.includeAvatar && row.avatarKey
              ? { avatar: await badgeAvatar(row.avatarKey) }
              : {}),
          });
        }
        return output.sort((a, b) => ids.indexOf(a.id) - ids.indexOf(b.id));
      },
      { isolationLevel: 'repeatable read', accessMode: 'read only' },
    );
    if (config.includeQr)
      for (const person of people)
        person.qrToken = await ticketTokenForBadge(actor, edition.id, person.id, d.tournamentId);
    const output = await renderBadges({
      config,
      edition: {
        name: edition.name,
        dates: dates(edition, d.language),
        logo: await logo(config.logoMediaId, edition.id),
      },
      people,
      language: d.language,
      mode: d.mode,
    });
    await db.transaction((tx) =>
      record(
        tx,
        actor,
        'badge.exported',
        edition.id,
        template.id,
        { count: output.count, pages: output.pages },
        d.tournamentId,
      ),
    );
    return output;
  } finally {
    exporting = false;
  }
}

export async function badgeTeams(actor: Principal, input: unknown) {
  const d = z
    .object({
      editionId: z.uuid(),
      tournamentId: z.uuid().optional(),
      q: z.string().trim().max(100).default(''),
    })
    .strict()
    .parse(input);
  await badgePermit(actor, 'badge.read', d.editionId, d.tournamentId);
  await limit('badge-teams:' + actor.user.id, 30);
  const filter = and(
    eq(s.team.editionId, d.editionId),
    d.q ? ilike(s.team.name, '%' + d.q.replace(/[\\%_]/g, '\\$&') + '%') : undefined,
    d.tournamentId
      ? sql`exists(select 1 from tournament_entry be where be.team_id=${s.team.id} and be.tournament_id=${d.tournamentId})`
      : undefined,
  );
  const [{ total }] = await getDb()
    .select({ total: sql<number>`count(*)::int` })
    .from(s.team)
    .where(filter);
  const rows = await getDb()
    .select({ id: s.team.id, name: s.team.name })
    .from(s.team)
    .where(filter)
    .orderBy(asc(s.team.name), asc(s.team.id))
    .limit(20);
  return { rows, total };
}
export async function deleteTemplate(actor: Principal, input: unknown) {
  const d = z
    .object({ editionId: z.uuid(), id: z.uuid(), revision: z.number().int().min(0) })
    .strict()
    .parse(input);
  requireRecent(actor);
  await badgePermit(actor, 'badge.manage', d.editionId);
  await getDb().transaction(async (tx) => {
    const [row] = await tx
      .select()
      .from(s.badgeTemplate)
      .where(and(eq(s.badgeTemplate.id, d.id), eq(s.badgeTemplate.editionId, d.editionId)))
      .for('update');
    if (!row) throw new AccessError('NOT_FOUND', 404);
    if (row.revision !== d.revision) throw new AccessError('CONFLICT', 409);
    await tx.delete(s.badgeTemplate).where(eq(s.badgeTemplate.id, row.id));
    await record(tx, actor, 'badge.template-deleted', d.editionId, row.id);
  });
  return { ok: true };
}
