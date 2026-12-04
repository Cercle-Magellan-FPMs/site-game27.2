import { and, eq, isNull, or, desc, sql } from 'drizzle-orm';
import { getDb } from '../db';
import * as s from '../db/schema';
import { type Principal } from '../auth/context';
import { backendConfig } from '../config';
import { editionInput, tournamentInput } from '../cms/model';
import { postgresContentRepository } from '../cms/repository';
import { countAccepted, hasAcceptance } from './common';
import { inWindow, activeEntryStates, regulationHash } from './model';
import { invitationEmailHash } from './teams';
import { renderNotification } from './notifications';
export async function publicRegistrationState(editionId: string, tournamentId?: string) {
  const [e] = await getDb()
    .select()
    .from(s.cmsResource)
    .where(and(eq(s.cmsResource.id, editionId), eq(s.cmsResource.kind, 'edition')));
  if (!e?.published || e.state !== 'published' || e.deletedAt)
    return { state: 'closed', open: false };
  const d = editionInput.parse(e.published);
  if (!backendConfig().eventRegistrationsEnabled || !d.registrationEnabled)
    return { state: 'disabled', open: false };
  let data: { registrationOpen: string | null; registrationClose: string | null } = d;
  let quota: null | number = null,
    count = 0,
    waitingList = false;
  if (tournamentId) {
    const [t] = await getDb()
      .select()
      .from(s.cmsResource)
      .where(
        and(
          eq(s.cmsResource.id, tournamentId),
          eq(s.cmsResource.editionId, editionId),
          eq(s.cmsResource.kind, 'tournament'),
        ),
      );
    if (!t?.published || t.deletedAt || t.state !== 'published')
      return { state: 'closed', open: false };
    const config = tournamentInput.parse(t.published);
    if (!config.confirmed || !config.visible) return { state: 'unconfirmed', open: false };
    if (!config.registrationEnabled) return { state: 'disabled', open: false };
    data = config;
    quota = config.maxEntries;
    waitingList = config.waitingList;
    count = await countAccepted(getDb(), tournamentId);
  }
  const dates = { opensAt: data.registrationOpen, closesAt: data.registrationClose };
  if (!inWindow(data.registrationOpen, data.registrationClose))
    return {
      state:
        data.registrationOpen && Date.parse(data.registrationOpen) > Date.now()
          ? 'scheduled'
          : 'closed',
      open: false,
      ...dates,
    };
  if (quota !== null && count >= quota)
    return { state: waitingList ? 'waitlist' : 'full', open: waitingList, remaining: 0, ...dates };
  return {
    state: 'open',
    open: true,
    remaining: quota === null ? null : Math.max(0, quota - count),
    ...dates,
  };
}
export async function participantState(
  actor: Principal,
  notificationPage = 1,
  language: 'fr' | 'en' = actor.user.language === 'en' ? 'en' : 'fr',
) {
  const db = getDb(),
    userId = actor.user.id;
  const [profile] = await db.select().from(s.profile).where(eq(s.profile.userId, userId));
  const published = await db
    .select()
    .from(s.cmsResource)
    .where(
      and(
        eq(s.cmsResource.kind, 'edition'),
        sql`${s.cmsResource.published} is not null`,
        or(
          and(eq(s.cmsResource.state, 'published'), isNull(s.cmsResource.deletedAt)),
          sql`exists(select 1 from event_registration r where r.edition_id=${s.cmsResource.id} and r.user_id=${userId})`,
          sql`exists(select 1 from team_membership m where m.edition_id=${s.cmsResource.id} and m.user_id=${userId})`,
        ),
      ),
    );
  const registrations = await db
    .select()
    .from(s.eventRegistration)
    .where(eq(s.eventRegistration.userId, userId))
    .orderBy(desc(s.eventRegistration.submittedAt));
  const editions = await Promise.all(
    published.map(async (row) => {
      const data = editionInput.parse(row.published),
        registration = registrations.find((r) => r.editionId === row.id);
      const missingProfile = data.requiredProfileFields.filter((k) => !profile?.[k]);
      const rulesAccepted = await hasAcceptance(db, userId, row.id, null, data);
      const tournaments = await postgresContentRepository.listTournaments(row.id);
      return {
        id: row.id,
        data,
        canManageTeams: row.state === 'published' && !row.deletedAt,
        registration,
        missingProfile,
        rulesAccepted,
        availability: await publicRegistrationState(row.id),
        tournaments: await Promise.all(
          tournaments.map(async (t) => ({
            id: t.id,
            name: t.name,
            mode: t.mode,
            confirmed: t.confirmed,
            availability: await publicRegistrationState(row.id, t.id),
            rosterDeadline: t.rosterDeadline,
          })),
        ),
      };
    }),
  );
  const teams = await db
    .select({
      id: s.team.id,
      editionId: s.team.editionId,
      name: s.team.name,
      state: s.team.state,
      captainUserId: s.team.captainUserId,
      hasLogo: sql<boolean>`${s.team.logoKey} is not null`,
    })
    .from(s.teamMembership)
    .innerJoin(
      s.team,
      and(eq(s.team.id, s.teamMembership.teamId), eq(s.team.editionId, s.teamMembership.editionId)),
    )
    .where(and(eq(s.teamMembership.userId, userId), isNull(s.teamMembership.leftAt)));
  const invitations = await db
    .select({
      id: s.teamInvitation.id,
      teamId: s.teamInvitation.teamId,
      editionId: s.teamInvitation.editionId,
      name: s.team.name,
      expiresAt: s.teamInvitation.expiresAt,
      state: s.teamInvitation.state,
    })
    .from(s.teamInvitation)
    .innerJoin(s.team, eq(s.team.id, s.teamInvitation.teamId))
    .where(
      and(
        or(
          eq(s.teamInvitation.targetUserId, userId),
          eq(s.teamInvitation.targetEmailHash, invitationEmailHash(actor.user.email)),
        ),
        eq(s.teamInvitation.state, 'pending'),
      ),
    )
    .orderBy(desc(s.teamInvitation.createdAt))
    .limit(100);
  const entryRows = await db
    .select()
    .from(s.tournamentEntry)
    .where(
      or(
        eq(s.tournamentEntry.individualUserId, userId),
        sql`exists(select 1 from entry_player p where p.entry_id=${s.tournamentEntry.id} and p.user_id=${userId})`,
        sql`exists(select 1 from team t where t.id=${s.tournamentEntry.teamId} and t.captain_user_id=${userId})`,
      ),
    )
    .orderBy(desc(s.tournamentEntry.createdAt));
  const entries = await Promise.all(
    entryRows.map(async (e) => {
      const [own] = await db
        .select({
          confirmedAt: s.entryPlayer.confirmedAt,
          withdrawnAt: s.entryPlayer.withdrawnAt,
          regulationHash: s.entryPlayer.regulationHash,
        })
        .from(s.entryPlayer)
        .where(and(eq(s.entryPlayer.entryId, e.id), eq(s.entryPlayer.userId, userId)));
      const [resource] = await db
        .select({ published: s.cmsResource.published })
        .from(s.cmsResource)
        .where(eq(s.cmsResource.id, e.tournamentId));
      const current = resource?.published ? tournamentInput.parse(resource.published) : null;
      return {
        id: e.id,
        editionId: e.editionId,
        tournamentId: e.tournamentId,
        name: String(e.snapshot.name || ''),
        teamName: e.snapshot.teamName,
        state: e.state,
        own: own
          ? {
              confirmedAt: own.confirmedAt,
              withdrawnAt: own.withdrawnAt,
              rulesCurrent:
                !!current && own.regulationHash === regulationHash('tournament', current),
            }
          : undefined,
        formVersionId: e.formVersionId,
      };
    }),
  );
  const notifications = await db
    .select()
    .from(s.notification)
    .where(eq(s.notification.userId, userId))
    .orderBy(desc(s.notification.createdAt), s.notification.id)
    .limit(30)
    .offset((Math.max(1, notificationPage) - 1) * 30);
  const [{ count: notificationTotal }] = await db
    .select({ count: sql<number>`count(*)::int` })
    .from(s.notification)
    .where(eq(s.notification.userId, userId));
  const schedule = [];
  for (const e of editions) {
    const relevant = new Set(
      entries
        .filter((r) => r.editionId === e.id && activeEntryStates.includes(r.state))
        .map((r) => r.tournamentId),
    );
    for (const item of await postgresContentRepository.items('schedule', e.id))
      if (!item.tournamentId || relevant.has(item.tournamentId))
        schedule.push({ ...item, editionName: e.data.name, timezone: e.data.timezone });
  }
  schedule.sort((a, b) => Date.parse(a.start || '') - Date.parse(b.start || ''));
  return {
    userId,
    profile,
    editions,
    registrations,
    teams,
    entries,
    invitations: invitations.map((i) => ({
      ...i,
      state: i.expiresAt.getTime() <= Date.now() ? 'expired' : i.state,
    })),
    notifications: notifications.map((n) => ({
      id: n.id,
      kind: n.kind,
      href: n.kind.startsWith('food-')
        ? `/${language}/account/catering/?editionId=${n.editionId}`
        : n.entryId
          ? `/${language}/account/play/tournaments/?entryId=${n.entryId}`
          : n.kind === 'team-invitation'
            ? `/${language}/account/play/invitations/?editionId=${n.editionId}`
            : n.teamId
              ? `/${language}/account/play/teams/?teamId=${n.teamId}`
              : `/${language}/account/play/registrations/?editionId=${n.editionId}`,
      createdAt: n.createdAt,
      readAt: n.readAt,
      ...renderNotification(n, language),
    })),
    notificationTotal,
    schedule,
    eventTechnicalEnabled: backendConfig().eventRegistrationsEnabled,
  };
}
export async function markNotificationRead(actor: Principal, id: string) {
  await getDb()
    .update(s.notification)
    .set({ readAt: new Date() })
    .where(and(eq(s.notification.id, id), eq(s.notification.userId, actor.user.id)));
}
