import { userScopeFilter } from './user-scope';
import { updateProfile, profileInput } from './profile';
import { and, desc, eq, gt, or, sql, inArray, asc, isNull } from 'drizzle-orm';
import { z } from 'zod';
import { getDb } from '../db';
import * as s from '../db/schema';
import { AccessError, requireRecent, type Principal } from '../auth/context';
import { authorize, effectivePermissions } from './permissions';
import { limit } from './rate-limit';
import { balance } from '../finance/service';
const scopeInput = z
  .object({
    userId: z.uuid(),
    editionId: z.uuid().optional(),
    tournamentId: z.uuid().optional(),
    intent: z.enum(['view', 'assignment']).default('view'),
  })
  .strict();
export async function userRecord(actor: Principal, input: unknown) {
  const d = scopeInput.parse(input),
    db = getDb();
  const scope = { editionId: d.editionId, tournamentId: d.tournamentId };
  await authorize(actor, 'users.read', scope);
  if (d.intent === 'assignment') await authorize(actor, 'roles.manage', { editionId: d.editionId });
  const global = (await effectivePermissions(actor.user.id)).some(
    (r) => r.scope === 'platform' && r.permission === 'users.manage',
  );
  if (d.editionId) {
    const [edition] = await db
      .select({ id: s.edition.id })
      .from(s.edition)
      .where(eq(s.edition.id, d.editionId));
    if (!edition) throw new AccessError('NOT_FOUND', 404);
  }
  if (d.tournamentId) {
    if (!d.editionId) throw new AccessError('INVALID_SCOPE', 400);
    const [t] = await db
      .select({ id: s.tournament.id })
      .from(s.tournament)
      .where(and(eq(s.tournament.id, d.tournamentId), eq(s.tournament.editionId, d.editionId)));
    if (!t) throw new AccessError('INVALID_SCOPE', 400);
  }
  if (!global && !d.editionId) throw new AccessError('INVALID_SCOPE', 400);
  const relation = d.editionId ? userScopeFilter(d.editionId, d.tournamentId) : sql`false`;
  const [record] = await db
    .select({ user: s.user, profile: s.profile, related: global ? sql<boolean>`true` : relation })
    .from(s.user)
    .leftJoin(s.profile, eq(s.profile.userId, s.user.id))
    .where(
      and(eq(s.user.id, d.userId), global || d.intent === 'assignment' ? undefined : relation),
    );
  if (!record) throw new AccessError('NOT_FOUND', 404);
  await limit('admin-user-record:' + actor.user.id, 30);
  async function can(permission: string) {
    try {
      await authorize(actor, permission, scope);
      return true;
    } catch (e) {
      if (e instanceof AccessError) return false;
      throw e;
    }
  }
  const assignmentOnly = !global && !record.related;
  const capabilities = {
    privateProfile: global,
    security: global,
    roles: await (async () => {
      try {
        await authorize(actor, 'roles.manage', { editionId: d.editionId });
        return true;
      } catch (e) {
        if (e instanceof AccessError) return false;
        throw e;
      }
    })(),
    registrations: await can('registration.manage'),
    entries: await can('entry.manage'),
    finance: await can('finance.read'),
    tickets: await can('checkin.read'),
    audit: await can('audit.read'),
    catering: await can('food.read'),
  };
  if (assignmentOnly) {
    capabilities.registrations = false;
    capabilities.entries = false;
    capabilities.finance = false;
    capabilities.tickets = false;
    capabilities.audit = false;
    capabilities.catering = false;
  }
  const roleOptionsAll = capabilities.roles
    ? await db
        .select({
          id: s.roleDefinition.id,
          name: s.roleDefinition.name,
          scope: s.roleDefinition.scope,
          tournamentId: s.roleDefinition.tournamentId,
          editionId: s.tournament.editionId,
          tournamentName: s.tournament.name,
          editionName: s.edition.name,
        })
        .from(s.roleDefinition)
        .leftJoin(s.tournament, eq(s.tournament.id, s.roleDefinition.tournamentId))
        .leftJoin(s.edition, eq(s.edition.id, s.tournament.editionId))
        .where(
          and(
            eq(s.roleDefinition.administrative, true),
            global
              ? d.editionId
                ? or(isNull(s.roleDefinition.tournamentId), eq(s.tournament.editionId, d.editionId))
                : undefined
              : or(
                  inArray(s.roleDefinition.name, ['treasurer', 'check-in', 'catering']),
                  eq(s.tournament.editionId, d.editionId!),
                ),
          ),
        )
        .orderBy(asc(s.roleDefinition.scope), asc(s.roleDefinition.name), asc(s.roleDefinition.id))
        .limit(501)
    : [];
  const roleOptions = roleOptionsAll.slice(0, 500);
  const roleOptionsHasMore = roleOptionsAll.length > 500;
  const editions = capabilities.roles
    ? await db
        .select({ id: s.edition.id, name: s.edition.name })
        .from(s.edition)
        .where(global ? undefined : eq(s.edition.id, d.editionId!))
    : [];
  const effective = capabilities.roles
    ? (await effectivePermissions(d.userId)).filter(
        (r) =>
          (global && (!d.editionId || r.scope === 'platform')) ||
          (r.editionId === d.editionId &&
            (d.tournamentId ? r.scope === 'edition' || r.tournamentId === d.tournamentId : true)),
      )
    : null;
  const roleContext = d.editionId
    ? and(
        global
          ? or(eq(s.roleAssignment.scope, 'platform'), eq(s.roleAssignment.editionId, d.editionId))
          : eq(s.roleAssignment.editionId, d.editionId),
        d.tournamentId
          ? or(
              eq(s.roleAssignment.scope, 'platform'),
              eq(s.roleAssignment.scope, 'edition'),
              eq(s.roleAssignment.tournamentId, d.tournamentId),
            )
          : undefined,
      )
    : undefined;
  // Every section has its own permission and whitelist; tokens, MFA secrets and answer bodies never leave this service.
  const cateringOrders = capabilities.catering
    ? await db
        .select({
          id: s.foodReservation.id,
          editionId: s.foodReservation.editionId,
          editionName: s.edition.name,
          reference: s.foodReservation.reference,
          state: s.foodReservation.state,
          createdAt: s.foodReservation.createdAt,
          slot: s.foodSlot.data,
        })
        .from(s.foodReservation)
        .innerJoin(s.edition, eq(s.edition.id, s.foodReservation.editionId))
        .innerJoin(
          s.foodSlot,
          and(
            eq(s.foodSlot.id, s.foodReservation.slotId),
            eq(s.foodSlot.editionId, s.foodReservation.editionId),
          ),
        )
        .where(
          and(
            eq(s.foodReservation.userId, d.userId),
            d.editionId ? eq(s.foodReservation.editionId, d.editionId) : undefined,
          ),
        )
        .orderBy(desc(s.foodReservation.createdAt))
        .limit(25)
    : null;
  const roles = capabilities.roles
    ? await db
        .select({
          id: s.roleAssignment.id,
          roleId: s.roleDefinition.id,
          name: s.roleDefinition.name,
          scope: s.roleAssignment.scope,
          editionId: s.roleAssignment.editionId,
          tournamentId: s.roleAssignment.tournamentId,
          tournamentName: s.tournament.name,
          editionName: s.edition.name,
        })
        .from(s.roleAssignment)
        .innerJoin(s.roleDefinition, eq(s.roleDefinition.id, s.roleAssignment.roleId))
        .leftJoin(s.tournament, eq(s.tournament.id, s.roleAssignment.tournamentId))
        .leftJoin(s.edition, eq(s.edition.id, s.roleAssignment.editionId))
        .where(and(eq(s.roleAssignment.userId, d.userId), roleContext))
        .limit(100)
    : null;
  const registrations = capabilities.registrations
    ? await db
        .select({
          id: s.eventRegistration.id,
          editionId: s.eventRegistration.editionId,
          editionName: s.edition.name,
          state: s.eventRegistration.state,
          createdAt: s.eventRegistration.submittedAt,
        })
        .from(s.eventRegistration)
        .innerJoin(s.edition, eq(s.edition.id, s.eventRegistration.editionId))
        .where(
          and(
            eq(s.eventRegistration.userId, d.userId),
            d.editionId ? eq(s.eventRegistration.editionId, d.editionId) : undefined,
          ),
        )
        .orderBy(desc(s.eventRegistration.submittedAt))
        .limit(25)
    : null;
  const entries = capabilities.entries
    ? await db
        .select({
          id: s.tournamentEntry.id,
          editionId: s.tournamentEntry.editionId,
          tournamentId: s.tournamentEntry.tournamentId,
          tournamentName: s.tournament.name,
          state: s.tournamentEntry.state,
        })
        .from(s.tournamentEntry)
        .innerJoin(s.tournament, eq(s.tournament.id, s.tournamentEntry.tournamentId))
        .where(
          and(
            or(
              eq(s.tournamentEntry.individualUserId, d.userId),
              sql`exists(select 1 from entry_player ep where ep.entry_id=${s.tournamentEntry.id} and ep.user_id=${d.userId})`,
            ),
            d.editionId ? eq(s.tournamentEntry.editionId, d.editionId) : undefined,
            d.tournamentId ? eq(s.tournamentEntry.tournamentId, d.tournamentId) : undefined,
          ),
        )
        .orderBy(desc(s.tournamentEntry.createdAt))
        .limit(25)
    : null;
  const teams =
    capabilities.registrations || capabilities.entries
      ? await db
          .select({
            id: s.team.id,
            name: s.team.name,
            editionId: s.team.editionId,
            captainUserId: s.team.captainUserId,
            state: s.team.state,
            leftAt: s.teamMembership.leftAt,
          })
          .from(s.teamMembership)
          .innerJoin(s.team, eq(s.team.id, s.teamMembership.teamId))
          .where(
            and(
              eq(s.teamMembership.userId, d.userId),
              d.editionId ? eq(s.team.editionId, d.editionId) : undefined,
              d.tournamentId
                ? sql`exists(select 1 from tournament_entry te where te.team_id=${s.team.id} and te.tournament_id=${d.tournamentId})`
                : undefined,
            ),
          )
          .orderBy(desc(s.teamMembership.joinedAt))
          .limit(25)
      : null;
  const orders = capabilities.finance
    ? await db
        .select({
          id: s.financialOrder.id,
          editionId: s.financialOrder.editionId,
          editionName: s.edition.name,
        })
        .from(s.financialOrder)
        .innerJoin(s.edition, eq(s.edition.id, s.financialOrder.editionId))
        .where(
          and(
            eq(s.financialOrder.userId, d.userId),
            d.editionId ? eq(s.financialOrder.editionId, d.editionId) : undefined,
          ),
        )
        .limit(25)
    : null;
  const finances = orders
    ? await Promise.all(
        orders.map(async (o) => {
          const { order, ...summary } = await balance(db, o.id);
          return {
            ...o,
            ...summary,
            currency: order.currency,
            exceptionState: order.exceptionState,
          };
        }),
      )
    : null;
  const tickets = capabilities.tickets
    ? await db
        .select({
          id: s.ticket.id,
          editionId: s.ticket.editionId,
          state: s.ticket.state,
          issuedAt: s.ticket.issuedAt,
          revokedAt: s.ticket.revokedAt,
        })
        .from(s.ticket)
        .where(
          and(
            eq(s.ticket.userId, d.userId),
            d.editionId ? eq(s.ticket.editionId, d.editionId) : undefined,
          ),
        )
        .limit(25)
    : null;
  const attendance = capabilities.tickets
    ? await db
        .select({
          id: s.checkInEvent.id,
          editionId: s.checkInEvent.editionId,
          action: s.checkInEvent.action,
          createdAt: s.checkInEvent.createdAt,
        })
        .from(s.checkInEvent)
        .where(
          and(
            eq(s.checkInEvent.userId, d.userId),
            d.editionId ? eq(s.checkInEvent.editionId, d.editionId) : undefined,
          ),
        )
        .orderBy(desc(s.checkInEvent.createdAt))
        .limit(25)
    : null;
  const sessions = global
    ? await db
        .select({
          id: s.session.id,
          createdAt: s.session.createdAt,
          updatedAt: s.session.updatedAt,
          expiresAt: s.session.expiresAt,
          userAgent: s.session.userAgent,
        })
        .from(s.session)
        .where(and(eq(s.session.userId, d.userId), gt(s.session.expiresAt, new Date())))
        .orderBy(desc(s.session.createdAt))
        .limit(50)
    : null;
  const accounts = global
    ? await db
        .select({
          provider: s.account.providerId,
          createdAt: s.account.createdAt,
          updatedAt: s.account.updatedAt,
        })
        .from(s.account)
        .where(eq(s.account.userId, d.userId))
        .limit(25)
    : null;
  const audit = capabilities.audit
    ? await db
        .select({
          id: s.auditEvent.id,
          action: s.auditEvent.action,
          createdAt: s.auditEvent.createdAt,
          editionId: s.auditEvent.editionId,
          tournamentId: s.auditEvent.tournamentId,
        })
        .from(s.auditEvent)
        .where(
          and(
            or(eq(s.auditEvent.targetUserId, d.userId), eq(s.auditEvent.actorId, d.userId)),
            d.editionId ? eq(s.auditEvent.editionId, d.editionId) : undefined,
            d.tournamentId ? eq(s.auditEvent.tournamentId, d.tournamentId) : undefined,
          ),
        )
        .orderBy(desc(s.auditEvent.createdAt))
        .limit(50)
    : null;
  const { user, profile } = record;
  await db.insert(s.auditEvent).values({
    actorId: actor.user.id,
    targetUserId: d.userId,
    action: 'user.record-read',
    resourceId: d.userId,
    editionId: d.editionId,
    tournamentId: d.tournamentId,
  });
  return {
    global,
    isSelf: actor.user.id === d.userId,
    assignmentOnly,
    scope,
    capabilities,
    identity: {
      id: user.id,
      username: profile?.username || null,
      nickname: profile?.nickname || null,
      avatar:
        profile?.avatarKey && !user.disabledAt
          ? '/api/avatar?userId=' + encodeURIComponent(user.id)
          : '/images/avatar-default.svg',
      bio: profile?.bio || null,
      language: user.language,
    },
    privateProfile: global
      ? {
          firstName: user.firstName,
          lastName: user.lastName,
          email: user.email,
          emailVerified: user.emailVerified,
          phone: profile?.phone || null,
          phoneCountry: profile?.phoneCountry || 'BE',
          discord: profile?.discord || null,
          createdAt: user.createdAt,
          disabledAt: user.disabledAt,
          deletionRequestedAt: user.deletionRequestedAt,
          twoFactorEnabled: user.twoFactorEnabled,
        }
      : null,
    roles,
    roleOptions,
    roleOptionsHasMore,
    editions,
    effective,
    registrations,
    entries,
    teams,
    finances,
    tickets,
    attendance,
    sessions,
    accounts,
    audit,
    limits: { roles: 100, overview: 25, sessions: 50, audit: 50 },
    catering: { implemented: true, rows: cateringOrders },
  };
}

export async function adminUpdateProfile(actor: Principal, userId: string, input: unknown) {
  await authorize(actor, 'users.manage');
  requireRecent(actor);
  await limit('admin-user-profile:' + actor.user.id, 10);
  const profile = profileInput.omit({ discoverable: true }).strict().parse(input);
  await updateProfile(z.uuid().parse(userId), profile, actor.user.id);
}

export async function adminRequestPasswordReset(
  actor: Principal,
  userId: string,
  headers: Headers,
) {
  await authorize(actor, 'users.manage');
  requireRecent(actor);
  await limit('admin-user-reset:' + actor.user.id, 5, 3600000);
  const [target] = await getDb()
    .select({ email: s.user.email, language: s.user.language })
    .from(s.user)
    .where(eq(s.user.id, z.uuid().parse(userId)));
  if (!target) throw new AccessError('NOT_FOUND', 404);
  const { getAuth } = await import('../auth');
  const { backendConfig } = await import('../config');
  await getAuth().api.requestPasswordReset({
    headers,
    body: {
      email: target.email,
      redirectTo: new URL(
        `/${target.language === 'en' ? 'en' : 'fr'}/account/reset/`,
        backendConfig().origin,
      ).toString(),
    },
  });
  await getDb().insert(s.auditEvent).values({
    actorId: actor.user.id,
    targetUserId: userId,
    action: 'admin.password-reset-requested',
    resourceId: userId,
  });
}
