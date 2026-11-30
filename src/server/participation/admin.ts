import { and, eq, ilike, inArray, isNull, or, sql, desc } from 'drizzle-orm';
import { participationLabel } from '../../lib/participation-i18n';
import { z } from 'zod';
import { getDb } from '../db';
import * as s from '../db/schema';
import { AccessError, requireRecent, type Principal } from '../auth/context';
import { authorize } from '../services/permissions';
import { findTeam, member } from './teams';
import { liveUser } from './common';
import { teamName, teamNameKey, decisionReason } from './model';
import { dissolveTx } from './lifecycle';
import { notifyMembers } from './notifications';
import { findEntry } from './entries';
import { history, transaction } from './common';
import { notify } from './notifications';
export async function adminParticipants(
  actor: Principal,
  editionId: string,
  options: {
    tournamentId?: string;
    kind: 'events' | 'entries' | 'teams';
    q?: string;
    state?: string;
    page?: number;
  },
) {
  const db = getDb(),
    tid = options.tournamentId;
  await authorize(actor, tid ? 'entry.manage' : 'registration.manage', {
    editionId,
    tournamentId: tid,
  });
  if (tid) {
    const [t] = await db
      .select()
      .from(s.tournament)
      .where(and(eq(s.tournament.id, tid), eq(s.tournament.editionId, editionId)));
    if (!t) throw new AccessError('NOT_FOUND', 404);
  }
  if (options.kind !== 'entries' && tid) throw new AccessError('INVALID_SCOPE', 400);
  const stats =
    options.kind === 'events'
      ? await db
          .select({ state: s.eventRegistration.state, count: sql<number>`count(*)::int` })
          .from(s.eventRegistration)
          .where(eq(s.eventRegistration.editionId, editionId))
          .groupBy(s.eventRegistration.state)
      : options.kind === 'teams'
        ? await db
            .select({ state: s.team.state, count: sql<number>`count(*)::int` })
            .from(s.team)
            .where(eq(s.team.editionId, editionId))
            .groupBy(s.team.state)
        : await db
            .select({ state: s.tournamentEntry.state, count: sql<number>`count(*)::int` })
            .from(s.tournamentEntry)
            .where(
              and(
                eq(s.tournamentEntry.editionId, editionId),
                tid ? eq(s.tournamentEntry.tournamentId, tid) : undefined,
              ),
            )
            .groupBy(s.tournamentEntry.state);
  const emailQueue = await db
    .select({ state: s.notificationOutbox.state, count: sql<number>`count(*)::int` })
    .from(s.notificationOutbox)
    .innerJoin(s.notification, eq(s.notification.id, s.notificationOutbox.notificationId))
    .where(
      and(
        eq(s.notification.editionId, editionId),
        tid ? eq(s.notification.tournamentId, tid) : undefined,
      ),
    )
    .groupBy(s.notificationOutbox.state);
  const deliveryEnabled =
    process.env.NOTIFICATION_EMAILS_ENABLED === 'true' &&
    process.env.NOTIFICATION_WORKER_ENABLED === 'true';
  const page = options.page || 1,
    search = options.q?.replace(/[\\%_]/g, '\\$&') || '';
  if (options.kind === 'events') {
    const filter = and(
      eq(s.eventRegistration.editionId, editionId),
      options.state ? eq(s.eventRegistration.state, options.state) : undefined,
      search
        ? or(
            ilike(s.user.name, '%' + search + '%'),
            ilike(s.user.email, '%' + search + '%'),
            ilike(s.profile.nickname, '%' + search + '%'),
          )
        : undefined,
    );
    const [{ total }] = await db
      .select({ total: sql<number>`count(*)::int` })
      .from(s.eventRegistration)
      .innerJoin(s.user, eq(s.eventRegistration.userId, s.user.id))
      .leftJoin(s.profile, eq(s.profile.userId, s.user.id))
      .where(filter);
    const rows = await db
      .select({
        registration: s.eventRegistration,
        person: {
          id: s.user.id,
          firstName: s.user.firstName,
          lastName: s.user.lastName,
          email: s.user.email,
          nickname: s.profile.nickname,
          discord: s.profile.discord,
          phone: s.profile.phone,
          disabledAt: s.user.disabledAt,
        },
      })
      .from(s.eventRegistration)
      .innerJoin(s.user, eq(s.eventRegistration.userId, s.user.id))
      .leftJoin(s.profile, eq(s.profile.userId, s.user.id))
      .where(filter)
      .orderBy(s.eventRegistration.submittedAt, s.eventRegistration.id)
      .limit(25)
      .offset((page - 1) * 25);
    return { rows, total, page, stats, emailQueue, deliveryEnabled };
  }
  if (options.kind === 'teams') {
    const filter = and(
      eq(s.team.editionId, editionId),
      options.state ? eq(s.team.state, options.state) : undefined,
      search ? ilike(s.team.name, '%' + search + '%') : undefined,
    );
    const rows = await db
      .select()
      .from(s.team)
      .where(filter)
      .orderBy(s.team.nameKey, s.team.id)
      .limit(25)
      .offset((page - 1) * 25);
    const [{ total }] = await db
      .select({ total: sql<number>`count(*)::int` })
      .from(s.team)
      .where(filter);
    return {
      rows: rows.map((t) => ({
        id: t.id,
        name: t.name,
        state: t.state,
        captainUserId: t.captainUserId,
        logo: t.logoKey ? '/team-media/' + t.id : null,
      })),
      total,
      page,
      stats,
      emailQueue,
      deliveryEnabled,
    };
  }
  const filter = and(
    eq(s.tournamentEntry.editionId, editionId),
    tid ? eq(s.tournamentEntry.tournamentId, tid) : undefined,
    options.state ? eq(s.tournamentEntry.state, options.state) : undefined,
    search
      ? sql`lower(${s.tournamentEntry.snapshot}::text) like ${'%' + search.toLowerCase() + '%'}`
      : undefined,
  );
  const rows = await db
    .select()
    .from(s.tournamentEntry)
    .where(filter)
    .orderBy(desc(s.tournamentEntry.createdAt), s.tournamentEntry.id)
    .limit(25)
    .offset((page - 1) * 25);
  const [{ total }] = await db
    .select({ total: sql<number>`count(*)::int` })
    .from(s.tournamentEntry)
    .where(filter);
  return { rows, total, page, stats, emailQueue, deliveryEnabled };
}
export async function adminEntryDetail(actor: Principal, id: string) {
  const db = getDb(),
    e = await findEntry(db, id);
  await authorize(actor, 'entry.manage', { editionId: e.editionId, tournamentId: e.tournamentId });
  const players = await db
    .select({
      player: s.entryPlayer,
      person: {
        id: s.user.id,
        firstName: s.user.firstName,
        lastName: s.user.lastName,
        email: s.user.email,
        nickname: s.profile.nickname,
        discord: s.profile.discord,
        phone: s.profile.phone,
        disabledAt: s.user.disabledAt,
      },
    })
    .from(s.entryPlayer)
    .innerJoin(s.user, eq(s.entryPlayer.userId, s.user.id))
    .leftJoin(s.profile, eq(s.profile.userId, s.user.id))
    .where(eq(s.entryPlayer.entryId, id));
  const responses = await db
    .select()
    .from(s.formResponse)
    .where(eq(s.formResponse.entryId, id))
    .orderBy(desc(s.formResponse.createdAt));
  const versions = await db
    .select()
    .from(s.formVersion)
    .where(
      and(eq(s.formVersion.tournamentId, e.tournamentId), eq(s.formVersion.state, 'published')),
    )
    .orderBy(desc(s.formVersion.version));
  const acceptances = await db
    .select({
      userId: s.regulationAcceptance.userId,
      hash: s.regulationAcceptance.hash,
      acceptedAt: s.regulationAcceptance.acceptedAt,
      language: s.regulationAcceptance.language,
    })
    .from(s.regulationAcceptance)
    .where(
      and(
        eq(s.regulationAcceptance.tournamentId, e.tournamentId),
        inArray(
          s.regulationAcceptance.userId,
          players.map((p) => p.person.id),
        ),
      ),
    );
  const history = await db
    .select()
    .from(s.registrationHistory)
    .where(eq(s.registrationHistory.entryId, id))
    .orderBy(desc(s.registrationHistory.createdAt))
    .limit(100);
  const teamMembers = e.teamId
    ? await db
        .select({ userId: s.teamMembership.userId, nickname: s.profile.nickname })
        .from(s.teamMembership)
        .leftJoin(s.profile, eq(s.profile.userId, s.teamMembership.userId))
        .where(and(eq(s.teamMembership.teamId, e.teamId), isNull(s.teamMembership.leftAt)))
    : [];
  return {
    entry: e,
    teamMembers,
    players: players.map((p) =>
      p.player.initialConfirmationAt
        ? p
        : { ...p, person: { id: p.person.id, nickname: p.person.nickname } },
    ),
    responses,
    versions,
    acceptances,
    history,
  };
}
export async function adminEventDetail(actor: Principal, id: string) {
  const db = getDb(),
    [r] = await db.select().from(s.eventRegistration).where(eq(s.eventRegistration.id, id));
  if (!r) throw new AccessError('NOT_FOUND', 404);
  await authorize(actor, 'registration.manage', { editionId: r.editionId });
  const [person] = await db
    .select({
      firstName: s.user.firstName,
      lastName: s.user.lastName,
      email: s.user.email,
      nickname: s.profile.nickname,
      discord: s.profile.discord,
      phone: s.profile.phone,
    })
    .from(s.user)
    .leftJoin(s.profile, eq(s.profile.userId, s.user.id))
    .where(eq(s.user.id, r.userId));
  const acceptances = await db
    .select({
      hash: s.regulationAcceptance.hash,
      acceptedAt: s.regulationAcceptance.acceptedAt,
      language: s.regulationAcceptance.language,
    })
    .from(s.regulationAcceptance)
    .where(
      and(
        eq(s.regulationAcceptance.editionId, r.editionId),
        eq(s.regulationAcceptance.userId, r.userId),
        isNull(s.regulationAcceptance.tournamentId),
      ),
    );
  const entries = await db
    .select({ id: s.tournamentEntry.id, name: s.tournament.name, state: s.tournamentEntry.state })
    .from(s.entryPlayer)
    .innerJoin(s.tournamentEntry, eq(s.tournamentEntry.id, s.entryPlayer.entryId))
    .innerJoin(s.tournament, eq(s.tournament.id, s.tournamentEntry.tournamentId))
    .where(and(eq(s.entryPlayer.userId, r.userId), eq(s.tournamentEntry.editionId, r.editionId)));
  const teams = await db
    .select({ id: s.team.id, name: s.team.name })
    .from(s.teamMembership)
    .innerJoin(s.team, eq(s.team.id, s.teamMembership.teamId))
    .where(
      and(
        eq(s.teamMembership.userId, r.userId),
        eq(s.teamMembership.editionId, r.editionId),
        isNull(s.teamMembership.leftAt),
      ),
    );
  return { registration: r, person, acceptances, entries, teams };
}
export const csvColumns = [
  'firstName',
  'lastName',
  'email',
  'nickname',
  'discord',
  'phone',
  'team',
  'position',
  'state',
  'tournament',
] as const;
export function csvCell(value: unknown) {
  let text = String(value ?? '').replace(/\u0000/g, '');
  if (/^[\s\uFEFF]*[=+@\-]/u.test(text) || /^[\t\r\n]/.test(text)) text = "'" + text;
  return '"' + text.replace(/"/g, '""') + '"';
}
export async function exportParticipants(
  actor: Principal,
  editionId: string,
  tournamentId: string | undefined,
  columns: unknown,
  language: 'fr' | 'en' = actor.user.language === 'en' ? 'en' : 'fr',
) {
  requireRecent(actor);
  const cols = z
    .array(z.enum(csvColumns))
    .min(1)
    .max(csvColumns.length)
    .refine((v) => new Set(v).size === v.length)
    .parse(columns);
  await authorize(actor, tournamentId ? 'entry.export' : 'registration.export', {
    editionId,
    tournamentId,
  });
  const db = getDb();
  let rows: Record<string, unknown>[];
  if (tournamentId) {
    const [t] = await db
      .select()
      .from(s.tournament)
      .where(and(eq(s.tournament.id, tournamentId), eq(s.tournament.editionId, editionId)));
    if (!t) throw new AccessError('NOT_FOUND', 404);
    rows = await db
      .select({
        firstName: s.user.firstName,
        lastName: s.user.lastName,
        email: s.user.email,
        nickname: s.profile.nickname,
        discord: s.profile.discord,
        phone: s.profile.phone,
        team: s.team.name,
        position: s.entryPlayer.position,
        state: s.tournamentEntry.state,
        tournament: s.tournament.name,
      })
      .from(s.tournamentEntry)
      .innerJoin(
        s.entryPlayer,
        and(
          eq(s.entryPlayer.entryId, s.tournamentEntry.id),
          isNull(s.entryPlayer.withdrawnAt),
          sql`${s.entryPlayer.initialConfirmationAt} is not null`,
        ),
      )
      .innerJoin(s.user, eq(s.user.id, s.entryPlayer.userId))
      .leftJoin(s.profile, eq(s.profile.userId, s.user.id))
      .leftJoin(s.team, eq(s.team.id, s.tournamentEntry.teamId))
      .innerJoin(s.tournament, eq(s.tournament.id, s.tournamentEntry.tournamentId))
      .where(
        and(
          eq(s.tournamentEntry.tournamentId, tournamentId),
          eq(s.tournamentEntry.editionId, editionId),
          inArray(s.tournamentEntry.state, ['pending', 'accepted', 'waitlisted']),
        ),
      );
  } else
    rows = await db
      .select({
        firstName: s.user.firstName,
        lastName: s.user.lastName,
        email: s.user.email,
        nickname: s.profile.nickname,
        discord: s.profile.discord,
        phone: s.profile.phone,
        state: s.eventRegistration.state,
      })
      .from(s.eventRegistration)
      .innerJoin(s.user, eq(s.user.id, s.eventRegistration.userId))
      .leftJoin(s.profile, eq(s.profile.userId, s.user.id))
      .where(eq(s.eventRegistration.editionId, editionId));
  if (rows.length > 10000) throw new AccessError('EXPORT_TOO_LARGE', 409);
  await db.insert(s.auditEvent).values({
    actorId: actor.user.id,
    action: 'participants.exported',
    resourceId: tournamentId || editionId,
    editionId,
    tournamentId,
  });
  return (
    '\uFEFF' +
    cols
      .map((c) =>
        csvCell(
          (
            {
              firstName: ['Prénom', 'First name'],
              lastName: ['Nom', 'Last name'],
              email: ['Email', 'Email'],
              nickname: ['Pseudo', 'Nickname'],
              discord: ['Discord', 'Discord'],
              phone: ['Téléphone', 'Phone'],
              team: ['Équipe', 'Team'],
              position: ['Position', 'Position'],
              state: ['Statut', 'Status'],
              tournament: ['Tournoi', 'Tournament'],
            } as Record<string, string[]>
          )[c][language === 'fr' ? 0 : 1],
        ),
      )
      .join(',') +
    '\r\n' +
    rows
      .map((r) =>
        cols
          .map((c) =>
            csvCell(
              ['state', 'position'].includes(c) && r[c]
                ? participationLabel(language, String(r[c]))
                : r[c],
            ),
          )
          .join(','),
      )
      .join('\r\n')
  );
}
export async function communicate(actor: Principal, tournamentId: string, message: unknown) {
  requireRecent(actor);
  const m = z
    .object({ fr: z.string().trim().min(1).max(2000), en: z.string().trim().min(1).max(2000) })
    .strict()
    .parse(message);
  const [t] = await getDb().select().from(s.tournament).where(eq(s.tournament.id, tournamentId));
  if (!t) throw new AccessError('NOT_FOUND', 404);
  await authorize(actor, 'participant.communicate', { editionId: t.editionId, tournamentId });
  return transaction(actor, t.editionId, async (tx) => {
    const people = await tx
      .selectDistinct({ userId: s.entryPlayer.userId })
      .from(s.entryPlayer)
      .innerJoin(s.tournamentEntry, eq(s.tournamentEntry.id, s.entryPlayer.entryId))
      .where(
        and(
          eq(s.tournamentEntry.tournamentId, tournamentId),
          inArray(s.tournamentEntry.state, ['pending', 'accepted', 'waitlisted']),
          isNull(s.entryPlayer.withdrawnAt),
          sql`${s.entryPlayer.initialConfirmationAt} is not null`,
        ),
      );
    const id = crypto.randomUUID();
    for (const p of people)
      await notify(
        tx,
        p.userId,
        'organizer-message',
        'message:' + id,
        { editionId: t.editionId, tournamentId },
        { message: m },
      );
    await history(
      tx,
      actor.user.id,
      'tournament.communicated',
      { editionId: t.editionId, tournamentId },
      undefined,
    );
    return { recipients: people.length };
  });
}

export async function adminTeamDetail(actor: Principal, id: string) {
  const db = getDb(),
    team = await findTeam(db, id);
  await authorize(actor, 'registration.manage', { editionId: team.editionId });
  const rows = await db
    .select({
      membership: s.teamMembership,
      person: {
        id: s.user.id,
        firstName: s.user.firstName,
        lastName: s.user.lastName,
        email: s.user.email,
        nickname: s.profile.nickname,
        discord: s.profile.discord,
        phone: s.profile.phone,
      },
      registrationId: s.eventRegistration.id,
    })
    .from(s.teamMembership)
    .innerJoin(s.user, eq(s.user.id, s.teamMembership.userId))
    .leftJoin(s.profile, eq(s.profile.userId, s.user.id))
    .leftJoin(
      s.eventRegistration,
      and(
        eq(s.eventRegistration.userId, s.user.id),
        eq(s.eventRegistration.editionId, team.editionId),
      ),
    )
    .where(eq(s.teamMembership.teamId, id));
  const entries = await db
    .select({
      id: s.tournamentEntry.id,
      state: s.tournamentEntry.state,
      snapshot: s.tournamentEntry.snapshot,
    })
    .from(s.tournamentEntry)
    .where(eq(s.tournamentEntry.teamId, id));
  return {
    team: {
      id: team.id,
      editionId: team.editionId,
      name: team.name,
      state: team.state,
      captainUserId: team.captainUserId,
      logo: team.logoKey ? '/team-media/' + team.id : null,
    },
    members: rows.map((r) => ({
      ...r,
      person: r.registrationId ? r.person : { id: r.person.id, nickname: r.person.nickname },
    })),
    entries,
  };
}
export async function adminTeamAction(
  actor: Principal,
  id: string,
  action: 'rename' | 'transfer' | 'dissolve',
  input: { name?: string; userId?: string; reason: string; cancelEntries?: boolean },
) {
  requireRecent(actor);
  decisionReason.parse(input.reason);
  const old = await findTeam(getDb(), id);
  await authorize(actor, 'registration.manage', { editionId: old.editionId });
  return transaction(actor, old.editionId, async (tx) => {
    const current = await findTeam(tx, id);
    if (current.state !== 'active') throw new AccessError('TEAM_CLOSED', 409);
    if (action === 'dissolve') {
      if (!input.cancelEntries)
        throw new AccessError('CANCEL_ENTRIES_ACKNOWLEDGEMENT_REQUIRED', 409);
      await dissolveTx(tx, current, actor.user.id, input.reason);
      return;
    }
    if (action === 'rename') {
      const name = teamName.parse(input.name).replace(/\s+/g, ' ');
      await tx
        .update(s.team)
        .set({ name, nameKey: teamNameKey(name), updatedAt: new Date() })
        .where(eq(s.team.id, id));
      await history(
        tx,
        actor.user.id,
        'team.renamed',
        { editionId: current.editionId, teamId: id },
        input.reason,
      );
      await notifyMembers(
        tx,
        id,
        'team-changed',
        'team-admin-rename:' + id + ':' + crypto.randomUUID(),
      );
    } else {
      const userId = z.string().min(1).max(100).parse(input.userId);
      await member(tx, userId, id);
      await liveUser(tx, userId);
      await tx
        .update(s.team)
        .set({ captainUserId: userId, updatedAt: new Date() })
        .where(eq(s.team.id, id));
      await history(
        tx,
        actor.user.id,
        'team.captain-transferred',
        { editionId: current.editionId, teamId: id },
        input.reason,
      );
      await notifyMembers(
        tx,
        id,
        'captain-transferred',
        'team-admin-transfer:' + id + ':' + crypto.randomUUID(),
      );
    }
  });
}
