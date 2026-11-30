import { eq } from 'drizzle-orm';
import * as s from '../db/schema';
import { baseRoles } from '../db/resource-ids';
import type { DbTransaction as Tx } from '../db';
export const operationalRoles = {
  treasurer: '27000000-0000-4000-8000-000000000025',
  'check-in': '27000000-0000-4000-8000-000000000026',
};
export const financePermissions = [
  'finance.read',
  'finance.configure',
  'finance.manage',
  'finance.adjust',
  'finance.refund',
  'finance.export',
  'ticket.manage',
  'checkin.read',
  'checkin.manage',
  'checkin.export',
  'operations.read',
];
export async function seedFinancePermissions(tx: Tx) {
  for (const id of financePermissions)
    await tx.insert(s.permission).values({ id, description: id }).onConflictDoNothing();
  for (const [name, id] of Object.entries(operationalRoles))
    await tx
      .insert(s.roleDefinition)
      .values({ id, name, scope: 'edition', administrative: true })
      .onConflictDoNothing();
  for (const roleId of [baseRoles.superadmin, baseRoles.comitee])
    for (const permissionId of financePermissions)
      await tx.insert(s.rolePermission).values({ roleId, permissionId }).onConflictDoNothing();
  for (const permissionId of [
    'admin.read',
    'finance.read',
    'finance.manage',
    'finance.adjust',
    'finance.refund',
    'finance.export',
    'operations.read',
  ])
    await tx
      .insert(s.rolePermission)
      .values({ roleId: operationalRoles.treasurer, permissionId })
      .onConflictDoNothing();
  for (const permissionId of [
    'admin.read',
    'checkin.read',
    'checkin.manage',
    'checkin.export',
    'operations.read',
  ])
    await tx
      .insert(s.rolePermission)
      .values({ roleId: operationalRoles['check-in'], permissionId })
      .onConflictDoNothing();
  for (const role of await tx
    .select()
    .from(s.roleDefinition)
    .where(eq(s.roleDefinition.scope, 'tournament')))
    await tx
      .insert(s.rolePermission)
      .values({ roleId: role.id, permissionId: 'operations.read' })
      .onConflictDoNothing();
}
