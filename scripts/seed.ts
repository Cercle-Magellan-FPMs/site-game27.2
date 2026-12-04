import { seedCateringPermissions } from '../src/server/catering/permissions';
import { seedBadgePermissions } from '../src/server/badges/permissions';
import { seedFinancePermissions } from '../src/server/finance/permissions';
import { Pool } from 'pg';
import { importCms } from '../src/server/cms/import';
import { drizzle } from 'drizzle-orm/node-postgres';
import { eq } from 'drizzle-orm';
import { randomUUID } from 'node:crypto';
import * as s from '../src/server/db/schema';
import { baseRoles, resourceIds } from '../src/server/db/resource-ids';
import { game27, tournaments } from '../src/content/editions';
const pool = new Pool({
  connectionString: process.env.MIGRATION_DATABASE_URL || process.env.DATABASE_URL,
  max: 1,
});
try {
  await drizzle(pool).transaction(async (tx) => {
    await tx
      .insert(s.edition)
      .values({
        id: resourceIds[game27.id as keyof typeof resourceIds],
        legacyId: game27.id,
        slug: game27.slug,
        name: game27.name,
        year: game27.year,
        startsAt: new Date(game27.start),
        endsAt: new Date(game27.end),
        timezone: game27.timezone,
        venue: game27.venue,
        address: game27.address,
        status: game27.status,
      })
      .onConflictDoNothing();
    const permissions = [
      'admin.read',
      'users.read',
      'users.manage',
      'roles.manage',
      'tournament.read',
      'audit.read',
      'mail.manage',
    ];
    for (const id of permissions)
      await tx.insert(s.permission).values({ id, description: id }).onConflictDoNothing();
    for (const [name, id] of Object.entries(baseRoles))
      await tx
        .insert(s.roleDefinition)
        .values({
          id,
          name,
          scope: name === 'comitee' ? 'edition' : 'platform',
          administrative: name !== 'user',
        })
        .onConflictDoNothing();
    for (const id of permissions)
      await tx
        .insert(s.rolePermission)
        .values({ roleId: baseRoles.superadmin, permissionId: id })
        .onConflictDoNothing();
    for (const id of [
      'admin.read',
      'users.read',
      'roles.manage',
      'tournament.read',
      'audit.read',
      'mail.manage',
    ])
      await tx
        .insert(s.rolePermission)
        .values({ roleId: baseRoles.comitee, permissionId: id })
        .onConflictDoNothing();
    for (const t of tournaments) {
      const id = resourceIds[t.id as keyof typeof resourceIds];
      await tx
        .insert(s.tournament)
        .values({
          id,
          editionId: resourceIds['edition-game-27'],
          legacyId: t.id,
          slug: t.slug,
          name: t.name,
          confirmed: t.confirmed,
          maxEntries: t.maxEntries,
        })
        .onConflictDoNothing();
      await tx
        .insert(s.roleDefinition)
        .values({
          id: randomUUID(),
          name: 'resp-tournament-' + t.slug,
          scope: 'tournament',
          administrative: true,
          tournamentId: id,
        })
        .onConflictDoNothing();
      const role = await tx
        .select()
        .from(s.roleDefinition)
        .where(eq(s.roleDefinition.tournamentId, id));
      for (const p of ['admin.read', 'tournament.read'])
        await tx
          .insert(s.rolePermission)
          .values({ roleId: role[0].id, permissionId: p })
          .onConflictDoNothing();
    }
  });
  await drizzle(pool, { schema: s }).transaction(importCms);
  await drizzle(pool, { schema: s }).transaction(seedFinancePermissions);
  await drizzle(pool, { schema: s }).transaction(seedBadgePermissions);
  await drizzle(pool, { schema: s }).transaction(seedCateringPermissions);
  console.log('Seed and CMS import complete; no accounts created; existing content preserved');
} catch {
  console.error('Seed failed');
  process.exitCode = 1;
} finally {
  await pool.end();
}
