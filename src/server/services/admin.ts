import { userScopeFilter } from './user-scope';
import { and, eq, or, ilike, inArray, desc, sql, type SQL, getTableColumns } from 'drizzle-orm';
import { handleUnavailableUser } from '../participation/lifecycle';
import { sendMail } from '../notifications/mail';
import { mailReady } from '../notifications/readiness';
import { getDb } from '../db';
import * as s from '../db/schema';
import { authorize, effectivePermissions } from './permissions';
import { AccessError, requireRecent, type Principal } from '../auth/context';
import { baseRoles } from '../db/resource-ids';
export async function adminState(
  actor: Principal,
  editionId?: string,
  search = '',
  roleId?: string,
  status?: string,
  pages: {
    users?: number;
    assignments?: number;
    audit?: number;
    auditSearch?: string;
    assignmentSearch?: string;
  } = {},
) {
  await authorize(actor, 'admin.read', { editionId });
  await authorize(actor, 'users.read', { editionId });
  const page = (n?: number) => (Number.isInteger(n) && n! > 0 && n! <= 100000 ? n! : 1);
  const db = getDb();
  const rights = await effectivePermissions(actor.user.id);
  const global = rights.some((r) => r.scope === 'platform' && r.permission === 'users.manage');
  // An unrelated permission in another edition never widens the user directory.
  const accessibleEditions = [
    ...new Set(
      rights
        .filter((r) => r.editionId && r.scope === 'edition' && r.permission === 'users.read')
        .map((r) => r.editionId!),
    ),
  ];
  const scopes = editionId
    ? accessibleEditions.filter((id) => id === editionId)
    : accessibleEditions;
  const editions = await db
    .select()
    .from(s.edition)
    .where(global ? undefined : inArray(s.edition.id, accessibleEditions));
  const tournaments = await db
    .select()
    .from(s.tournament)
    .where(
      global
        ? editionId
          ? eq(s.tournament.editionId, editionId)
          : undefined
        : inArray(s.tournament.editionId, scopes),
    );
  const roles = await db
    .select()
    .from(s.roleDefinition)
    .where(
      global
        ? undefined
        : or(
            inArray(
              s.roleDefinition.tournamentId,
              tournaments.map((t) => t.id),
            ),
            inArray(s.roleDefinition.name, ['treasurer', 'check-in', 'catering']),
          ),
    );
  let users: {
    id: string;
    firstName?: string;
    lastName?: string;
    username?: string | null;
    nickname: string | null;
    email?: string;
    emailVerified?: boolean;
    disabledAt?: Date | null;
  }[] = [];
  if (global || search.trim().length >= 3) {
    const safe = search.replace(/[\\%_]/g, '\\$&');
    const filter: SQL[] = [];
    if (!global) filter.push(editionId ? userScopeFilter(editionId) : sql`false`);
    if (search)
      filter.push(
        or(
          ...(global
            ? [
                ilike(s.user.firstName, '%' + safe + '%'),
                ilike(s.user.lastName, '%' + safe + '%'),
                ilike(s.user.email, '%' + safe + '%'),
              ]
            : []),
          ilike(s.profile.username, '%' + safe + '%'),
          ilike(s.profile.nickname, '%' + safe + '%'),
        )!,
      );
    if (status === 'disabled') filter.push(sql`${s.user.disabledAt} is not null`);
    if (status === 'active') filter.push(sql`${s.user.disabledAt} is null`);
    if (status === 'verified') filter.push(eq(s.user.emailVerified, true));
    if (roleId) {
      const ids = await db
        .select({ id: s.roleAssignment.userId })
        .from(s.roleAssignment)
        .where(
          and(
            eq(s.roleAssignment.roleId, roleId),
            global
              ? editionId
                ? eq(s.roleAssignment.editionId, editionId)
                : undefined
              : inArray(s.roleAssignment.editionId, scopes),
          ),
        );
      filter.push(
        inArray(
          s.user.id,
          ids.map((r) => r.id),
        ),
      );
    }
    const rows = await db
      .select({
        id: s.user.id,
        firstName: s.user.firstName,
        lastName: s.user.lastName,
        nickname: s.profile.nickname,
        username: s.profile.username,
        email: s.user.email,
        emailVerified: s.user.emailVerified,
        disabledAt: s.user.disabledAt,
      })
      .from(s.user)
      .leftJoin(s.profile, eq(s.profile.userId, s.user.id))
      .where(and(...filter))
      .orderBy(s.user.id)
      .limit(50)
      .offset((page(pages.users) - 1) * 50);
    users = global ? rows : rows.map(({ id, nickname, username }) => ({ id, nickname, username }));
  }
  const has = (permission: string) =>
    rights.some(
      (r) =>
        r.permission === permission &&
        (r.scope === 'platform' || (r.scope === 'edition' && r.editionId === editionId)),
    );
  const canManageRoles = has('roles.manage'),
    canAudit = has('audit.read');
  const assignments = canManageRoles
    ? await db
        .select({
          id: s.roleAssignment.id,
          userId: s.roleAssignment.userId,
          roleId: s.roleAssignment.roleId,
          scope: s.roleAssignment.scope,
          editionId: s.roleAssignment.editionId,
          tournamentId: s.roleAssignment.tournamentId,
          nickname: s.profile.nickname,
          username: s.profile.username,
          roleName: s.roleDefinition.name,
          editionName: s.edition.name,
          tournamentName: s.tournament.name,
        })
        .from(s.roleAssignment)
        .innerJoin(s.roleDefinition, eq(s.roleDefinition.id, s.roleAssignment.roleId))
        .leftJoin(s.profile, eq(s.profile.userId, s.roleAssignment.userId))
        .leftJoin(s.edition, eq(s.edition.id, s.roleAssignment.editionId))
        .leftJoin(s.tournament, eq(s.tournament.id, s.roleAssignment.tournamentId))
        .where(
          and(
            global
              ? editionId
                ? eq(s.roleAssignment.editionId, editionId)
                : undefined
              : inArray(s.roleAssignment.editionId, scopes),
            pages.assignmentSearch
              ? or(
                  eq(s.roleAssignment.userId, pages.assignmentSearch),
                  ilike(
                    s.profile.username,
                    '%' + pages.assignmentSearch.replace(/[\\%_]/g, '\\$&') + '%',
                  ),
                  ilike(
                    s.profile.nickname,
                    '%' + pages.assignmentSearch.replace(/[\\%_]/g, '\\$&') + '%',
                  ),
                )
              : undefined,
          ),
        )
        .orderBy(s.roleAssignment.id)
        .limit(50)
        .offset((page(pages.assignments) - 1) * 50)
    : [];
  const audit = canAudit
    ? await db
        .select({
          ...getTableColumns(s.auditEvent),
          actorNickname: s.profile.nickname,
          actorUsername: s.profile.username,
          editionName: s.edition.name,
          tournamentName: s.tournament.name,
        })
        .from(s.auditEvent)
        .leftJoin(s.profile, eq(s.profile.userId, s.auditEvent.actorId))
        .leftJoin(s.edition, eq(s.edition.id, s.auditEvent.editionId))
        .leftJoin(s.tournament, eq(s.tournament.id, s.auditEvent.tournamentId))
        .where(
          and(
            global
              ? editionId
                ? eq(s.auditEvent.editionId, editionId)
                : undefined
              : inArray(s.auditEvent.editionId, scopes),
            pages.auditSearch
              ? ilike(s.auditEvent.action, '%' + pages.auditSearch.replace(/[\\%_]/g, '\\$&') + '%')
              : undefined,
          ),
        )
        .orderBy(desc(s.auditEvent.createdAt))
        .limit(50)
        .offset((page(pages.audit) - 1) * 50)
    : [];
  let stats: Record<string, number> | null = null;
  if (global) {
    const [counts] = await db
      .select({
        total: sql<number>`count(*)::int`,
        verified: sql<number>`count(*) filter(where ${s.user.emailVerified})::int`,
        active: sql<number>`count(*) filter(where ${s.user.disabledAt} is null)::int`,
      })
      .from(s.user);
    const admins = new Set(
      (
        await db
          .select({ id: s.roleAssignment.userId })
          .from(s.roleAssignment)
          .innerJoin(s.roleDefinition, eq(s.roleAssignment.roleId, s.roleDefinition.id))
          .where(eq(s.roleDefinition.administrative, true))
      ).map((r) => r.id),
    );
    stats = { ...counts, administrative: admins.size };
  }
  return {
    global,
    canManageRoles,
    canAudit,
    editions,
    tournaments,
    roles,
    users,
    assignments,
    audit,
    stats,
    services: { database: true, smtp: await mailReady() },
  };
}
export async function manageUser(
  actor: Principal,
  targetId: string,
  action: 'disable' | 'enable' | 'revoke-sessions' | 'reset-mfa',
) {
  await authorize(actor, 'users.manage');
  requireRecent(actor);
  if (targetId === actor.user.id) throw new AccessError('SELF_ADMIN_ACTION');
  const db = getDb();
  let notice: { email: string; language: 'fr' | 'en' } | undefined;
  await db.transaction(async (tx) => {
    await tx.execute(sql`select pg_advisory_xact_lock(270027)`);
    const [target] = await tx.select().from(s.user).where(eq(s.user.id, targetId));
    if (!target) throw new AccessError('NOT_FOUND', 404);
    notice = { email: target.email, language: target.language === 'en' ? 'en' : 'fr' };
    const root = await tx
      .select()
      .from(s.roleAssignment)
      .where(
        and(
          eq(s.roleAssignment.userId, targetId),
          eq(s.roleAssignment.roleId, baseRoles.superadmin),
        ),
      );
    if (root.length && action === 'disable') {
      const roots = await tx
        .select()
        .from(s.roleAssignment)
        .innerJoin(s.user, eq(s.roleAssignment.userId, s.user.id))
        .where(
          and(eq(s.roleAssignment.roleId, baseRoles.superadmin), sql`${s.user.disabledAt} is null`),
        );
      if (roots.length <= 1) throw new AccessError('LAST_SUPERADMIN');
    }
    if (action === 'disable' || action === 'enable')
      await tx
        .update(s.user)
        .set({ disabledAt: action === 'disable' ? new Date() : null, updatedAt: new Date() })
        .where(eq(s.user.id, targetId));
    if (action === 'disable')
      await handleUnavailableUser(tx, targetId, actor.user.id, 'account-disabled');
    if (action === 'reset-mfa') {
      await tx.delete(s.twoFactor).where(eq(s.twoFactor.userId, targetId));
      await tx.update(s.user).set({ twoFactorEnabled: false }).where(eq(s.user.id, targetId));
    }
    if (action !== 'enable') await tx.delete(s.session).where(eq(s.session.userId, targetId));
    await tx.insert(s.auditEvent).values({
      actorId: actor.user.id,
      targetUserId: targetId,
      action: 'user.' + action,
      resourceId: targetId,
    });
  });
  if (notice)
    try {
      await sendMail(notice.email, notice.language, 'security');
    } catch {
      console.warn('Security notification delivery unavailable');
    }
}
