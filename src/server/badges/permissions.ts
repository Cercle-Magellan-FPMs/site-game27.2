import { eq } from 'drizzle-orm';
import type { DbTransaction } from '../db';
import * as s from '../db/schema';
import { baseRoles } from '../db/resource-ids';
import { operationalRoles } from '../finance/permissions';
export const badgePermissions = [
  'badge.read',
  'badge.manage',
  'badge.export',
  'badge.names',
  'badge.qr',
] as const;
export async function seedBadgePermissions(tx: DbTransaction) {
  for (const id of badgePermissions)
    await tx.insert(s.permission).values({ id, description: id }).onConflictDoNothing();
  for (const roleId of [baseRoles.superadmin, baseRoles.comitee])
    for (const permissionId of badgePermissions)
      await tx.insert(s.rolePermission).values({ roleId, permissionId }).onConflictDoNothing();
  for (const permissionId of ['badge.read', 'badge.export']) {
    await tx
      .insert(s.rolePermission)
      .values({ roleId: operationalRoles['check-in'], permissionId })
      .onConflictDoNothing();
    const roles = await tx
      .select({ id: s.roleDefinition.id })
      .from(s.roleDefinition)
      .where(eq(s.roleDefinition.scope, 'tournament'));
    for (const role of roles)
      await tx
        .insert(s.rolePermission)
        .values({ roleId: role.id, permissionId })
        .onConflictDoNothing();
  }
}
