import { and, eq, isNull } from 'drizzle-orm';
import { randomUUID } from 'node:crypto';
import type { DbTransaction } from '../db';
import * as s from '../db/schema';
import { cateringConfig, foodProduct } from './model';
import { lockFoodEdition } from './common';
/** Explicit structure-only option: no photos, published values, inventory, slots, orders or role assignments. */
export async function duplicateFoodStructure(
  tx: DbTransaction,
  sourceId: string,
  targetId: string,
) {
  await lockFoodEdition(tx, sourceId);
  const [oldConfig] = await tx
    .select()
    .from(s.foodConfiguration)
    .where(eq(s.foodConfiguration.editionId, sourceId));
  if (oldConfig)
    await tx.insert(s.foodConfiguration).values({
      editionId: targetId,
      draft: cateringConfig.parse({ terms: oldConfig.draft.terms }),
      published: null,
    });
  const categories = await tx
      .select()
      .from(s.foodCategory)
      .where(and(eq(s.foodCategory.editionId, sourceId), isNull(s.foodCategory.archivedAt))),
    mapping = new Map<string, string>();
  for (const c of categories) {
    const id = randomUUID();
    mapping.set(c.id, id);
    await tx.insert(s.foodCategory).values({ id, editionId: targetId, draft: c.draft });
  }
  const products = await tx
    .select()
    .from(s.foodProduct)
    .where(and(eq(s.foodProduct.editionId, sourceId), isNull(s.foodProduct.archivedAt)));
  for (const p of products) {
    const draft = foodProduct.parse({
      ...p.draft,
      categoryId: p.draft.categoryId ? mapping.get(p.draft.categoryId) || null : null,
      photoId: null,
      indicativePriceCents: null,
      currency: 'EUR',
      allergensConfirmed: false,
      stockMode: 'unconfigured',
      stockTotal: null,
      maxPerUser: null,
      available: false,
      allSlots: false,
      slotIds: [],
      availableFrom: null,
      availableUntil: null,
      variants: p.draft.variants.map((v) => ({
        ...v,
        id: randomUUID(),
        stockTotal: null,
        price: { mode: 'unknown', cents: null },
      })),
      optionGroups: p.draft.optionGroups.map((g) => ({
        ...g,
        id: randomUUID(),
        choices: g.choices.map((c) => ({ ...c, id: randomUUID(), extraIndicativeCents: null })),
      })),
    });
    await tx
      .insert(s.foodProduct)
      .values({ editionId: targetId, draft, draftCategoryId: draft.categoryId });
  }
}
