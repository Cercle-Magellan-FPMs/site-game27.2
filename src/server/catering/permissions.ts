import type { DbTransaction } from '../db';
import * as s from '../db/schema';
import { baseRoles } from '../db/resource-ids';
export const cateringRole = '27000000-0000-4000-8000-000000000027';
export const foodPermissions = [
  'food.read',
  'food.configure',
  'food.publish',
  'food.prepare',
  'food.collect',
  'food.cancel',
  'food.export',
] as const;
export async function seedCateringPermissions(tx: DbTransaction) {
  for (const id of foodPermissions)
    await tx.insert(s.permission).values({ id, description: id }).onConflictDoNothing();
  await tx
    .insert(s.roleDefinition)
    .values({ id: cateringRole, name: 'catering', scope: 'edition', administrative: true })
    .onConflictDoNothing();
  for (const roleId of [baseRoles.superadmin, baseRoles.comitee, cateringRole])
    for (const permissionId of [...foodPermissions, 'admin.read'])
      await tx.insert(s.rolePermission).values({ roleId, permissionId }).onConflictDoNothing();
}
