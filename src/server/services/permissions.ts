import { and, eq, sql } from 'drizzle-orm';
import { getDb } from '../db';
import * as s from '../db/schema';
import { AccessError, requireRecent, type Principal } from '../auth/context';
import { baseRoles } from '../db/resource-ids';
import { randomUUID } from 'node:crypto';
export type Scope = { editionId?: string; tournamentId?: string };
export async function effectivePermissions(userId: string) {
  return getDb()
    .select({
      assignmentId: s.roleAssignment.id,
      roleId: s.roleDefinition.id,
      roleName: s.roleDefinition.name,
      administrative: s.roleDefinition.administrative,
      scope: s.roleAssignment.scope,
      editionId: s.roleAssignment.editionId,
      tournamentId: s.roleAssignment.tournamentId,
      permission: s.rolePermission.permissionId,
    })
    .from(s.roleAssignment)
    .innerJoin(s.roleDefinition, eq(s.roleAssignment.roleId, s.roleDefinition.id))
    .leftJoin(s.rolePermission, eq(s.rolePermission.roleId, s.roleDefinition.id))
    .where(eq(s.roleAssignment.userId, userId));
}
export async function authorize(principal: Principal, permission: string, scope: Scope = {}) {
  if (principal.user.disabledAt) throw new AccessError('FORBIDDEN');
  if (!principal.user.twoFactorEnabled || !principal.session.mfaVerifiedAt)
    throw new AccessError('MFA_REQUIRED');
  const rows = await effectivePermissions(principal.user.id);
  const allowed = rows.some(
    (r) =>
      r.permission === permission &&
      (r.scope === 'platform' ||
        (r.editionId === scope.editionId &&
          (r.scope === 'edition' || r.tournamentId === scope.tournamentId))),
  );
  if (!allowed) throw new AccessError('FORBIDDEN');
}
export async function assignRole(
  actor: Principal,
  input: { userId: string; roleId: string; editionId?: string; tournamentId?: string },
) {
  requireRecent(actor);
  const db = getDb();
  const [role] = await db
    .select()
    .from(s.roleDefinition)
    .where(eq(s.roleDefinition.id, input.roleId));
  if (!role || !role.administrative) throw new AccessError('INVALID_ROLE', 400);
  if (role.name === 'edition-creator') {
    const existing = await db
      .select()
      .from(s.roleAssignment)
      .where(
        and(
          eq(s.roleAssignment.userId, input.userId),
          eq(s.roleAssignment.roleId, baseRoles.comitee),
        ),
      );
    if (!existing.length) throw new AccessError('COMMITTEE_REQUIRED', 400);
  }

  const [target] = await db.select().from(s.user).where(eq(s.user.id, input.userId));
  if (!target || target.disabledAt || !target.emailVerified)
    throw new AccessError('INVALID_USER', 400);
  if (['treasurer', 'check-in', 'catering'].includes(role.name))
    await authorize(actor, 'roles.manage', { editionId: input.editionId });
  else if (role.scope !== 'tournament') await authorize(actor, 'users.manage');
  else await authorize(actor, 'roles.manage', { editionId: input.editionId });
  if (
    (role.scope === 'edition' && !input.editionId) ||
    (role.scope === 'tournament' &&
      (!input.editionId || !input.tournamentId || role.tournamentId !== input.tournamentId)) ||
    (role.scope === 'platform' && (input.editionId || input.tournamentId)) ||
    (role.scope === 'edition' && input.tournamentId)
  )
    throw new AccessError('INVALID_SCOPE', 400);
  if (role.scope === 'tournament') {
    const [t] = await db
      .select()
      .from(s.tournament)
      .where(
        and(eq(s.tournament.id, input.tournamentId!), eq(s.tournament.editionId, input.editionId!)),
      );
    if (!t) throw new AccessError('INVALID_SCOPE', 400);
  }
  return db.transaction(async (tx) => {
    const [a] = await tx
      .insert(s.roleAssignment)
      .values({
        userId: input.userId,
        roleId: role.id,
        scope: role.scope,
        editionId: input.editionId,
        tournamentId: input.tournamentId,
      })
      .onConflictDoNothing()
      .returning();
    if (a)
      await tx.insert(s.auditEvent).values({
        actorId: actor.user.id,
        targetUserId: input.userId,
        action: 'permission.granted',
        resourceId: a.id,
        editionId: a.editionId,
        tournamentId: a.tournamentId,
      });
    return a;
  });
}
export async function removeRole(actor: Principal, assignmentId: string) {
  requireRecent(actor);
  const db = getDb();
  const [a] = await db.select().from(s.roleAssignment).where(eq(s.roleAssignment.id, assignmentId));
  if (!a) throw new AccessError('NOT_FOUND', 404);
  const [role] = await db.select().from(s.roleDefinition).where(eq(s.roleDefinition.id, a.roleId));
  if (role && ['treasurer', 'check-in', 'catering'].includes(role.name))
    await authorize(actor, 'roles.manage', { editionId: a.editionId || undefined });
  else if (a.scope !== 'tournament') await authorize(actor, 'users.manage');
  else await authorize(actor, 'roles.manage', { editionId: a.editionId || undefined });
  return db.transaction(async (tx) => {
    await tx.execute(sql`select pg_advisory_xact_lock(270027)`);
    if (a.roleId === baseRoles.superadmin) {
      const roots = await tx
        .select()
        .from(s.roleAssignment)
        .innerJoin(s.user, eq(s.roleAssignment.userId, s.user.id))
        .where(
          and(eq(s.roleAssignment.roleId, baseRoles.superadmin), sql`${s.user.disabledAt} is null`),
        );
      if (roots.length <= 1) throw new AccessError('LAST_SUPERADMIN');
    }
    await tx.delete(s.roleAssignment).where(eq(s.roleAssignment.id, a.id));
    await tx.insert(s.auditEvent).values({
      actorId: actor.user.id,
      targetUserId: a.userId,
      action: 'permission.revoked',
      resourceId: a.id,
      editionId: a.editionId,
      tournamentId: a.tournamentId,
    });
  });
}
export async function ensureTournamentRole(
  tournamentId: string,
  executor?: import('../cms/service').Tx,
) {
  const apply = async (tx: import('../cms/service').Tx) => {
    const [t] = await tx.select().from(s.tournament).where(eq(s.tournament.id, tournamentId));
    if (!t) throw new AccessError('NOT_FOUND', 404);
    await tx
      .insert(s.roleDefinition)
      .values({
        id: randomUUID(),
        name: `resp-tournament-${t.slug}-${t.id}`,
        scope: 'tournament',
        administrative: true,
        tournamentId: t.id,
      })
      .onConflictDoNothing();
    const [role] = await tx
      .select()
      .from(s.roleDefinition)
      .where(eq(s.roleDefinition.tournamentId, t.id));
    for (const permissionId of [
      'admin.read',
      'tournament.read',
      'tournament.manage',
      'content.manage',
      'content.publish',
      'media.manage',
      'media.publish',
      'form.manage',
      'entry.manage',
      'entry.export',
      'participant.communicate',
      'operations.read',
      'badge.read',
      'badge.export',
    ]) {
      const [permission] = await tx
        .select()
        .from(s.permission)
        .where(eq(s.permission.id, permissionId));
      if (permission)
        await tx
          .insert(s.rolePermission)
          .values({ roleId: role.id, permissionId })
          .onConflictDoNothing();
    }
    return role;
  };
  return executor ? apply(executor) : getDb().transaction(apply);
}
