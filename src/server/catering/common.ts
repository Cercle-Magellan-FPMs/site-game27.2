import { and, eq, sql } from 'drizzle-orm';
import { createHash } from 'node:crypto';
import { getDb, type DbTransaction } from '../db';
import * as s from '../db/schema';
import { AccessError, requireRecent, type Principal } from '../auth/context';
import { authorize } from '../services/permissions';
export const foodGates = () => ({
  menu: process.env.FOOD_MENU_ENABLED === 'true',
  reservations:
    process.env.FOOD_RESERVATIONS_ENABLED === 'true' &&
    process.env.REAL_DATA_COLLECTION_ENABLED === 'true',
  kitchen: process.env.FOOD_KITCHEN_ENABLED === 'true',
});
export async function foodPermit(
  actor: Principal,
  permission: string,
  editionId: string,
  write = false,
) {
  if (write) requireRecent(actor);
  await authorize(actor, permission, { editionId });
  const [edition] = await getDb().select().from(s.edition).where(eq(s.edition.id, editionId));
  if (!edition) throw new AccessError('NOT_FOUND', 404);
  return edition;
}
/** A shared transaction lock serialises all menu/stock/capacity changes in one edition, including across replicas. */
export async function lockFoodEdition(tx: DbTransaction, editionId: string) {
  await tx.execute(
    sql`select pg_advisory_xact_lock(hashtextextended(${'game-food:' + editionId},0))`,
  );
}
export async function foodAudit(
  tx: DbTransaction,
  actor: Principal,
  action: string,
  editionId: string,
  resourceId: string,
) {
  await tx.insert(s.auditEvent).values({ actorId: actor.user.id, action, editionId, resourceId });
}
export function foodHash(value: unknown) {
  const stable = (v: unknown): unknown =>
    Array.isArray(v)
      ? v.map(stable)
      : v && typeof v === 'object'
        ? Object.fromEntries(
            Object.entries(v)
              .sort(([a], [b]) => a.localeCompare(b))
              .map(([k, x]) => [k, stable(x)]),
          )
        : v;
  return createHash('sha256')
    .update(JSON.stringify(stable(value)))
    .digest('hex');
}
export async function publicFoodEdition(
  editionId: string,
  tx: ReturnType<typeof getDb> | DbTransaction = getDb(),
  booking = false,
) {
  const [r] = await tx
    .select({ state: s.cmsResource.state })
    .from(s.cmsResource)
    .where(
      and(
        eq(s.cmsResource.id, editionId),
        eq(s.cmsResource.kind, 'edition'),
        sql`${s.cmsResource.deletedAt} is null`,
        booking
          ? eq(s.cmsResource.state, 'published')
          : sql`${s.cmsResource.state} in ('published','archived')`,
      ),
    );
  if (!r) throw new AccessError('NOT_FOUND', 404);
  return r;
}
