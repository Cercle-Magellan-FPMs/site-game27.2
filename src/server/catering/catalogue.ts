import { and, eq, isNull, sql, asc } from 'drizzle-orm';
import { z } from 'zod';
import { getDb, type DbTransaction } from '../db';
import * as s from '../db/schema';
import { AccessError, type Principal } from '../auth/context';
import { limit } from '../services/rate-limit';
import {
  cateringConfig,
  foodCategory,
  foodProduct,
  foodSlot,
  assertFoodPublication,
  foodSlotOpen,
} from './model';
import { foodPermit, lockFoodEdition, foodAudit, foodGates, publicFoodEdition } from './common';
const identity = z.object({
  editionId: z.uuid(),
  id: z.uuid().optional(),
  revision: z.number().int().min(0).optional(),
  publish: z.boolean().default(false),
});
function revision(old: { revision: number } | undefined, expected: number | undefined) {
  if (old && old.revision !== expected) throw new AccessError('CONFLICT', 409);
}
function bilingual(title: { fr: string; en: string }) {
  if (!title.fr || !title.en) throw new AccessError('FOOD_TRANSLATIONS_REQUIRED', 400);
}
export async function foodConfiguration(actor: Principal, editionId: string) {
  await foodPermit(actor, 'food.configure', editionId);
  const [config] = await getDb()
    .select()
    .from(s.foodConfiguration)
    .where(eq(s.foodConfiguration.editionId, editionId));
  return {
    config: config || { editionId, draft: cateringConfig.parse({}), published: null, revision: 0 },
    gates: foodGates(),
  };
}
export async function saveFoodConfiguration(actor: Principal, input: unknown) {
  const d = z
    .object({
      editionId: z.uuid(),
      revision: z.number().int().min(0),
      data: cateringConfig,
      publish: z.boolean().default(false),
    })
    .strict()
    .parse(input);
  await foodPermit(actor, 'food.configure', d.editionId, true);
  if (d.publish) await foodPermit(actor, 'food.publish', d.editionId);
  return getDb().transaction(async (tx) => {
    await lockFoodEdition(tx, d.editionId);
    const [old] = await tx
      .select()
      .from(s.foodConfiguration)
      .where(eq(s.foodConfiguration.editionId, d.editionId));
    revision(old, d.revision);
    if (!old && d.revision !== 0) throw new AccessError('CONFLICT', 409);
    const values = {
      draft: d.data,
      published: d.publish ? d.data : old?.published || null,
      revision: (old?.revision || 0) + 1,
      updatedAt: new Date(),
    };
    const [row] = old
      ? await tx
          .update(s.foodConfiguration)
          .set(values)
          .where(eq(s.foodConfiguration.editionId, d.editionId))
          .returning()
      : await tx
          .insert(s.foodConfiguration)
          .values({ editionId: d.editionId, ...values })
          .returning();
    await foodAudit(
      tx,
      actor,
      d.publish ? 'food.configuration-published' : 'food.configuration-saved',
      d.editionId,
      d.editionId,
    );
    return row;
  });
}
export async function foodCatalogue(actor: Principal, editionId: string) {
  await foodPermit(actor, 'food.configure', editionId);
  const db = getDb();
  const [categories, products, slots] = await Promise.all([
    db
      .select()
      .from(s.foodCategory)
      .where(eq(s.foodCategory.editionId, editionId))
      .orderBy(asc(s.foodCategory.createdAt))
      .limit(501),
    db
      .select()
      .from(s.foodProduct)
      .where(eq(s.foodProduct.editionId, editionId))
      .orderBy(asc(s.foodProduct.createdAt))
      .limit(501),
    db
      .select()
      .from(s.foodSlot)
      .where(eq(s.foodSlot.editionId, editionId))
      .orderBy(asc(s.foodSlot.startsAt))
      .limit(501),
  ]);
  return { categories, products, slots };
}
export async function saveFoodCategory(actor: Principal, input: unknown) {
  const d = identity
    .extend({ data: foodCategory, archived: z.boolean().default(false) })
    .strict()
    .parse(input);
  await foodPermit(actor, 'food.configure', d.editionId, true);
  if (d.publish) {
    await foodPermit(actor, 'food.publish', d.editionId);
    bilingual(d.data.title);
  }
  return getDb().transaction(async (tx) => {
    await lockFoodEdition(tx, d.editionId);
    const [old] = d.id
      ? await tx
          .select()
          .from(s.foodCategory)
          .where(and(eq(s.foodCategory.editionId, d.editionId), eq(s.foodCategory.id, d.id)))
      : [];
    if (d.id && !old) throw new AccessError('NOT_FOUND', 404);
    revision(old, d.revision);
    const values = {
      draft: d.data,
      published: d.publish ? d.data : old?.published || null,
      archivedAt: d.archived ? new Date() : null,
      revision: (old?.revision || 0) + 1,
      updatedAt: new Date(),
    };
    const [row] = old
      ? await tx.update(s.foodCategory).set(values).where(eq(s.foodCategory.id, old.id)).returning()
      : await tx
          .insert(s.foodCategory)
          .values({ editionId: d.editionId, ...values })
          .returning();
    await foodAudit(
      tx,
      actor,
      d.publish ? 'food.category-published' : 'food.category-saved',
      d.editionId,
      row.id,
    );
    return row;
  });
}
/** Counts reservations that still consume inventory, including already prepared/collected food. */
export async function foodUsage(tx: DbTransaction, editionId: string, excludeId?: string) {
  const rows = await tx
    .select({
      productId: s.foodReservationLine.productId,
      variantId: s.foodReservationLine.variantId,
      quantity: s.foodReservationLine.quantity,
      userId: s.foodReservation.userId,
    })
    .from(s.foodReservationLine)
    .innerJoin(
      s.foodReservation,
      and(
        eq(s.foodReservationLine.reservationId, s.foodReservation.id),
        eq(s.foodReservationLine.editionId, s.foodReservation.editionId),
      ),
    )
    .where(
      and(
        eq(s.foodReservation.editionId, editionId),
        sql`${s.foodReservation.state}<>'draft'`,
        eq(s.foodReservation.inventoryReleased, false),
        excludeId ? sql`${s.foodReservation.id}<>${excludeId}` : undefined,
      ),
    );
  return rows;
}
export async function foodSlotUsage(
  tx: DbTransaction,
  editionId: string,
  slotId: string,
  excludeId?: string,
) {
  const result = await tx.execute(
    sql`select count(distinct r.id)::integer as orders,coalesce(sum(l.portions),0)::integer as portions from food_reservation r left join food_reservation_line l on l.reservation_id=r.id and l.edition_id=r.edition_id where r.edition_id=${editionId} and r.slot_id=${slotId} and r.state<>'draft' and not r.capacity_released ${excludeId ? sql`and r.id<>${excludeId}` : sql``}`,
  );
  return result.rows[0] as { orders: number; portions: number };
}
export async function saveFoodProduct(actor: Principal, input: unknown) {
  const d = identity
    .extend({ data: foodProduct, archived: z.boolean().default(false) })
    .strict()
    .parse(input);
  await foodPermit(actor, 'food.configure', d.editionId, true);
  if (d.publish) {
    await foodPermit(actor, 'food.publish', d.editionId);
    assertFoodPublication(d.data);
  }
  await limit('food-config:' + actor.user.id, 40);
  return getDb().transaction(async (tx) => {
    await lockFoodEdition(tx, d.editionId);
    const [old] = d.id
      ? await tx
          .select()
          .from(s.foodProduct)
          .where(and(eq(s.foodProduct.id, d.id), eq(s.foodProduct.editionId, d.editionId)))
      : [];
    if (d.id && !old) throw new AccessError('NOT_FOUND', 404);
    revision(old, d.revision);
    if (d.data.categoryId) {
      const [c] = await tx
        .select()
        .from(s.foodCategory)
        .where(
          and(eq(s.foodCategory.editionId, d.editionId), eq(s.foodCategory.id, d.data.categoryId)),
        );
      if (!c || c.archivedAt || (d.publish && !c.published))
        throw new AccessError('INVALID_SCOPE', 400);
    }
    if (d.data.photoId) {
      const [m] = await tx
        .select()
        .from(s.mediaAsset)
        .where(
          and(
            eq(s.mediaAsset.id, d.data.photoId),
            eq(s.mediaAsset.editionId, d.editionId),
            isNull(s.mediaAsset.tournamentId),
          ),
        );
      const [owned] = m
        ? await tx.select().from(s.foodMedia).where(eq(s.foodMedia.mediaId, m.id))
        : [];
      if (!m || !m.mime.startsWith('image/') || m.category === 'proof' || (!m.public && !owned))
        throw new AccessError('INVALID_MEDIA', 400);
      if (owned && (!old || owned.productId !== old.id))
        throw new AccessError('INVALID_MEDIA', 400);
      if (d.publish && (!m.public || !m.approved || !m.alt.fr || !m.alt.en))
        throw new AccessError('MEDIA_NOT_APPROVED', 400);
    }
    for (const id of d.data.slotIds) {
      const [slot] = await tx
        .select({ id: s.foodSlot.id })
        .from(s.foodSlot)
        .where(and(eq(s.foodSlot.id, id), eq(s.foodSlot.editionId, d.editionId)));
      if (!slot) throw new AccessError('INVALID_SCOPE', 400);
    }
    if (d.publish && old) {
      const usage = (await foodUsage(tx, d.editionId)).filter((r) => r.productId === old.id);
      const total = usage.reduce((a, r) => a + r.quantity, 0);
      if (d.data.stockMode === 'limited' && d.data.stockTotal! < total)
        throw new AccessError('FOOD_STOCK_BELOW_RESERVED', 409);
      for (const v of d.data.variants)
        if (
          v.stockTotal !== null &&
          v.stockTotal <
            usage.filter((r) => r.variantId === v.id).reduce((a, r) => a + r.quantity, 0)
        )
          throw new AccessError('FOOD_STOCK_BELOW_RESERVED', 409);
    }
    const values = {
      draft: d.data,
      draftCategoryId: d.data.categoryId,
      draftPhotoId: d.data.photoId,
      published: d.publish ? d.data : old?.published || null,
      publishedCategoryId: d.publish ? d.data.categoryId : old?.publishedCategoryId || null,
      publishedPhotoId: d.publish ? d.data.photoId : old?.publishedPhotoId || null,
      stockTotal: d.publish
        ? d.data.stockMode === 'limited'
          ? d.data.stockTotal
          : null
        : (old?.stockTotal ?? null),
      publishedVersion: (old?.publishedVersion || 0) + (d.publish ? 1 : 0),
      revision: (old?.revision || 0) + 1,
      archivedAt: d.archived ? new Date() : null,
      updatedAt: new Date(),
    };
    const [row] = old
      ? await tx.update(s.foodProduct).set(values).where(eq(s.foodProduct.id, old.id)).returning()
      : await tx
          .insert(s.foodProduct)
          .values({ editionId: d.editionId, ...values })
          .returning();
    await foodAudit(
      tx,
      actor,
      d.publish ? 'food.product-published' : 'food.product-saved',
      d.editionId,
      row.id,
    );
    return row;
  });
}
export async function saveFoodSlot(actor: Principal, input: unknown) {
  const d = identity.omit({ publish: true }).extend({ data: foodSlot }).strict().parse(input);
  await foodPermit(actor, 'food.configure', d.editionId, true);
  return getDb().transaction(async (tx) => {
    await lockFoodEdition(tx, d.editionId);
    const [old] = d.id
      ? await tx
          .select()
          .from(s.foodSlot)
          .where(and(eq(s.foodSlot.id, d.id), eq(s.foodSlot.editionId, d.editionId)))
      : [];
    if (d.id && !old) throw new AccessError('NOT_FOUND', 404);
    revision(old, d.revision);
    if (d.data.status === 'open') bilingual(d.data.label);
    if (old) {
      const used = await foodSlotUsage(tx, d.editionId, old.id);
      if (
        (d.data.capacityOrders !== null && d.data.capacityOrders < used.orders) ||
        (d.data.capacityPortions !== null && d.data.capacityPortions < used.portions)
      )
        throw new AccessError('FOOD_CAPACITY_BELOW_RESERVED', 409);
      if (
        used.orders &&
        (old.startsAt.getTime() !== Date.parse(d.data.startsAt) ||
          old.endsAt.getTime() !== Date.parse(d.data.endsAt))
      )
        throw new AccessError('FOOD_SLOT_HAS_RESERVATIONS', 409);
    }
    const values = {
      data: d.data,
      startsAt: new Date(d.data.startsAt),
      endsAt: new Date(d.data.endsAt),
      status: d.data.status,
      capacityOrders: d.data.capacityOrders,
      capacityPortions: d.data.capacityPortions,
      revision: (old?.revision || 0) + 1,
      updatedAt: new Date(),
    };
    const [row] = old
      ? await tx.update(s.foodSlot).set(values).where(eq(s.foodSlot.id, old.id)).returning()
      : await tx
          .insert(s.foodSlot)
          .values({ editionId: d.editionId, ...values })
          .returning();
    await foodAudit(tx, actor, 'food.slot-saved', d.editionId, row.id);
    return row;
  });
}
export async function publicFoodMenu(editionId: string) {
  if (!foodGates().menu)
    return { closed: true, config: null, categories: [], products: [], slots: [] };
  const parent = await publicFoodEdition(editionId);
  const db = getDb(),
    [config] = await db
      .select()
      .from(s.foodConfiguration)
      .where(eq(s.foodConfiguration.editionId, editionId));
  if (!config?.published?.menuPublished)
    return { closed: true, config: null, categories: [], products: [], slots: [] };
  const categories = (
    await db
      .select()
      .from(s.foodCategory)
      .where(
        and(
          eq(s.foodCategory.editionId, editionId),
          isNull(s.foodCategory.archivedAt),
          sql`${s.foodCategory.published} is not null`,
        ),
      )
  )
    .map((c) => ({ id: c.id, ...c.published! }))
    .sort((a, b) => a.order - b.order);
  const allowedCategories = new Set(categories.map((c) => c.id));
  const products = (
    await db
      .select()
      .from(s.foodProduct)
      .where(
        and(
          eq(s.foodProduct.editionId, editionId),
          isNull(s.foodProduct.archivedAt),
          sql`${s.foodProduct.published} is not null`,
        ),
      )
  )
    .filter((p) => !p.published!.categoryId || allowedCategories.has(p.published!.categoryId!))
    .map((p) => ({ id: p.id, version: p.publishedVersion, ...p.published! }))
    .sort((a, b) => a.order - b.order);
  const inventory = await db.execute(
    sql`select l.product_id as id,l.variant_id as variant,coalesce(sum(l.quantity),0)::integer as quantity from food_reservation_line l join food_reservation r on r.id=l.reservation_id and r.edition_id=l.edition_id where r.edition_id=${editionId} and r.state<>'draft' and not r.inventory_released group by l.product_id,l.variant_id`,
  );
  const inventoryRows = inventory.rows as {
      id: string;
      variant: string | null;
      quantity: number;
    }[],
    now = Date.now();
  const visibleProducts = products.map((product) => {
    const usage = inventoryRows.filter((row) => row.id === product.id),
      used = usage.reduce((sum, row) => sum + row.quantity, 0),
      remaining =
        product.stockMode === 'unlimited'
          ? null
          : product.stockMode === 'limited'
            ? Math.max(0, product.stockTotal! - used)
            : 0;
    const variants = product.variants.map((v) => ({
      ...v,
      available:
        !v.archived &&
        (remaining === null || remaining > 0) &&
        (v.stockTotal === null ||
          v.stockTotal >
            usage
              .filter((row) => row.variant === v.id)
              .reduce((sum, row) => sum + row.quantity, 0)),
    }));
    const available =
      product.available &&
      product.allergensConfirmed &&
      (remaining === null || remaining > 0) &&
      (!product.availableFrom || now >= Date.parse(product.availableFrom)) &&
      (!product.availableUntil || now < Date.parse(product.availableUntil)) &&
      (!variants.some((v) => !v.archived) || variants.some((v) => v.available));
    return { ...product, available, variants };
  });
  const slots = (
    await db
      .select()
      .from(s.foodSlot)
      .where(and(eq(s.foodSlot.editionId, editionId), eq(s.foodSlot.status, 'open')))
      .orderBy(asc(s.foodSlot.startsAt))
  )
    .filter((r) => foodSlotOpen(config.published!, r.data, new Date()))
    .map((r) => ({ id: r.id, ...r.data }));
  const capacity = await db.execute(
    sql`select r.slot_id as id,count(distinct r.id)::integer as orders,coalesce(sum(l.portions),0)::integer as portions from food_reservation r left join food_reservation_line l on l.reservation_id=r.id and l.edition_id=r.edition_id where r.edition_id=${editionId} and r.state<>'draft' and not r.capacity_released group by r.slot_id`,
  );
  const used = new Map(
    (capacity.rows as { id: string; orders: number; portions: number }[]).map((row) => [
      row.id,
      row,
    ]),
  );
  const availableSlots = slots
    .map((slot) => {
      const usage = used.get(slot.id) || { orders: 0, portions: 0 };
      return {
        ...slot,
        remainingOrders: slot.capacityOrders === null ? null : slot.capacityOrders - usage.orders,
        remainingPortions:
          slot.capacityPortions === null ? null : slot.capacityPortions - usage.portions,
      };
    })
    .filter(
      (slot) =>
        (slot.remainingOrders === null || slot.remainingOrders > 0) &&
        (slot.remainingPortions === null || slot.remainingPortions > 0),
    );
  return {
    closed: false,
    config: config.published,
    categories,
    products: visibleProducts,
    slots: availableSlots,
    reservationsOpen:
      parent.state === 'published' &&
      foodGates().reservations &&
      config.published.reservationsEnabled,
  };
}
