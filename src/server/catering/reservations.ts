import { and, eq, sql, asc } from 'drizzle-orm';
import { randomBytes, randomUUID } from 'node:crypto';
import { z } from 'zod';
import { getDb, type DbTransaction } from '../db';
import * as s from '../db/schema';
import { AccessError, type Principal } from '../auth/context';
import { limit } from '../services/rate-limit';
import { notify, type NotificationKind } from '../participation/notifications';
import {
  foodGates,
  foodPermit,
  lockFoodEdition,
  foodHash,
  publicFoodEdition,
  foodAudit,
} from './common';
import { foodUsage, foodSlotUsage } from './catalogue';
import {
  reservationInput,
  foodSlotOpen,
  participantCanChange,
  configuredFoodPrice,
  type FoodLineSnapshot,
  type FoodState,
} from './model';
type Reservation = typeof s.foodReservation.$inferSelect;
type Line = z.infer<typeof reservationInput>['lines'][number];
function participant(actor: Principal) {
  if (actor.user.disabledAt || !actor.user.emailVerified) throw new AccessError('FORBIDDEN');
}
function bookingGate() {
  if (!foodGates().reservations || !foodGates().menu)
    throw new AccessError('FOOD_RESERVATIONS_CLOSED', 409);
}
function canonicalLines(lines: Line[]) {
  const merged = new Map<string, Line>();
  for (const source of lines) {
    const line = { ...source, optionIds: [...source.optionIds].sort() };
    const key = foodHash({ ...line, quantity: 0 });
    const old = merged.get(key);
    if (old) old.quantity += line.quantity;
    else merged.set(key, line);
  }
  const result = [...merged.values()].sort((a, b) => foodHash(a).localeCompare(foodHash(b)));
  if (result.some((l) => l.quantity > 100)) throw new AccessError('FOOD_QUANTITY_LIMIT', 400);
  return result;
}
async function settings(tx: DbTransaction, editionId: string) {
  const [c] = await tx
    .select()
    .from(s.foodConfiguration)
    .where(eq(s.foodConfiguration.editionId, editionId));
  if (!c?.published) throw new AccessError('FOOD_RESERVATIONS_CLOSED', 409);
  return c.published;
}
async function eligible(tx: DbTransaction, actor: Principal, editionId: string, policy: string) {
  participant(actor);
  const [user] = await tx
    .select({ disabledAt: s.user.disabledAt, emailVerified: s.user.emailVerified })
    .from(s.user)
    .where(eq(s.user.id, actor.user.id));
  if (!user || user.disabledAt || !user.emailVerified) throw new AccessError('FORBIDDEN');
  if (policy === 'accepted-event-registration') {
    const [registration] = await tx
      .select({ id: s.eventRegistration.id })
      .from(s.eventRegistration)
      .where(
        and(
          eq(s.eventRegistration.editionId, editionId),
          eq(s.eventRegistration.userId, actor.user.id),
          eq(s.eventRegistration.state, 'accepted'),
        ),
      );
    if (!registration) throw new AccessError('FOOD_ELIGIBILITY_REQUIRED', 409);
  }
}
async function makeLines(
  tx: DbTransaction,
  editionId: string,
  userId: string,
  slotId: string,
  lines: Line[],
  excludeId?: string,
) {
  const now = Date.now(),
    usage = await foodUsage(tx, editionId, excludeId),
    result = [];
  for (const l of canonicalLines(lines)) {
    const [p] = await tx
      .select()
      .from(s.foodProduct)
      .where(and(eq(s.foodProduct.editionId, editionId), eq(s.foodProduct.id, l.productId)));
    const data = p?.published;
    if (
      !p ||
      !data ||
      p.archivedAt ||
      !data.available ||
      data.stockMode === 'unconfigured' ||
      !data.allergensConfirmed ||
      p.publishedVersion !== l.productVersion ||
      (!data.allSlots && !data.slotIds.includes(slotId)) ||
      (data.availableFrom && now < Date.parse(data.availableFrom)) ||
      (data.availableUntil && now >= Date.parse(data.availableUntil))
    )
      throw new AccessError('FOOD_PRODUCT_UNAVAILABLE', 409);
    if (data.categoryId) {
      const [category] = await tx
        .select()
        .from(s.foodCategory)
        .where(
          and(eq(s.foodCategory.id, data.categoryId), eq(s.foodCategory.editionId, editionId)),
        );
      if (!category?.published || category.archivedAt)
        throw new AccessError('FOOD_PRODUCT_UNAVAILABLE', 409);
    }
    const descriptivePrice = configuredFoodPrice(data, l.variantId, l.optionIds);
    const related = usage.filter((u) => u.productId === p.id);
    const sum = (rows: { quantity: number }[]) => rows.reduce((n, r) => n + r.quantity, 0);
    const pending = result.filter((r) => r.productId === p.id);
    if (data.stockMode === 'limited' && sum(related) + sum(pending) + l.quantity > data.stockTotal!)
      throw new AccessError('FOOD_OUT_OF_STOCK', 409);
    if (
      data.maxPerUser !== null &&
      sum(related.filter((u) => u.userId === userId)) + sum(pending) + l.quantity > data.maxPerUser
    )
      throw new AccessError('FOOD_USER_LIMIT', 409);
    const variant = l.variantId ? data.variants.find((v) => v.id === l.variantId) : null;
    if (
      variant?.stockTotal !== null &&
      variant?.stockTotal !== undefined &&
      sum(related.filter((u) => u.variantId === l.variantId)) +
        sum(pending.filter((u) => u.variantId === l.variantId)) +
        l.quantity >
        variant.stockTotal
    )
      throw new AccessError('FOOD_OUT_OF_STOCK', 409);
    const snapshot: FoodLineSnapshot = {
      productVersion: p.publishedVersion,
      title: data.title,
      variantTitle: variant?.title || null,
      options: data.optionGroups.flatMap((g) =>
        g.choices
          .filter((c) => l.optionIds.includes(c.id))
          .map((c) => ({ id: c.id, groupId: g.id, title: c.title, groupTitle: g.title })),
      ),
      indicativeUnitPriceCents: descriptivePrice,
      currency: data.currency,
      portionsPerUnit: data.portionsPerUnit,
    };
    result.push({
      editionId,
      productId: p.id,
      variantId: l.variantId,
      optionIds: l.optionIds,
      quantity: l.quantity,
      portions: l.quantity * data.portionsPerUnit,
      snapshot,
    });
  }
  return result;
}
async function slotFor(tx: DbTransaction, editionId: string, slotId: string) {
  const [slot] = await tx
    .select()
    .from(s.foodSlot)
    .where(and(eq(s.foodSlot.id, slotId), eq(s.foodSlot.editionId, editionId)));
  if (!slot) throw new AccessError('INVALID_SCOPE', 400);
  return slot;
}
async function validateSlot(
  tx: DbTransaction,
  editionId: string,
  slotId: string,
  portions: number,
  excludeId?: string,
) {
  const config = await settings(tx, editionId),
    slot = await slotFor(tx, editionId, slotId);
  if (!config.menuPublished || !foodSlotOpen(config, slot.data, new Date()))
    throw new AccessError('FOOD_SLOT_CLOSED', 409);
  const usage = await foodSlotUsage(tx, editionId, slotId, excludeId);
  if (
    (slot.capacityOrders !== null && usage.orders + 1 > slot.capacityOrders) ||
    (slot.capacityPortions !== null && usage.portions + portions > slot.capacityPortions)
  )
    throw new AccessError('FOOD_SLOT_FULL', 409);
  return { config, slot };
}
async function ownerRow(tx: DbTransaction, actor: Principal, editionId: string, id: string) {
  const [row] = await tx
    .select()
    .from(s.foodReservation)
    .where(
      and(
        eq(s.foodReservation.id, id),
        eq(s.foodReservation.editionId, editionId),
        eq(s.foodReservation.userId, actor.user.id),
      ),
    )
    .for('update');
  if (!row) throw new AccessError('NOT_FOUND', 404);
  return row;
}
async function detail(tx: DbTransaction, row: Reservation) {
  const lines = await tx
    .select()
    .from(s.foodReservationLine)
    .where(
      and(
        eq(s.foodReservationLine.reservationId, row.id),
        eq(s.foodReservationLine.editionId, row.editionId),
      ),
    )
    .orderBy(asc(s.foodReservationLine.id));
  const events = await tx
    .select({
      action: s.foodReservationEvent.action,
      fromState: s.foodReservationEvent.fromState,
      toState: s.foodReservationEvent.toState,
      createdAt: s.foodReservationEvent.createdAt,
    })
    .from(s.foodReservationEvent)
    .where(eq(s.foodReservationEvent.reservationId, row.id))
    .orderBy(asc(s.foodReservationEvent.createdAt));
  const slot = await slotFor(tx, row.editionId, row.slotId);
  const {
    requestHash: _hash,
    idempotencyKey: _key,
    userId: _user,
    collectedBy: _staff,
    ...safe
  } = row;
  return { ...safe, slot: { id: slot.id, ...slot.data }, lines, events };
}
async function event(
  tx: DbTransaction,
  actor: Principal,
  row: Reservation,
  action: string,
  fromState: string | null,
  commandKey: string,
  hash: string,
  reason?: string,
) {
  await tx.insert(s.foodReservationEvent).values({
    editionId: row.editionId,
    reservationId: row.id,
    actorId: actor.user.id,
    action,
    fromState,
    toState: row.state,
    commandKey,
    requestHash: hash,
    reason,
  });
  const kind: NotificationKind | undefined =
    action === 'reserved'
      ? 'food-reserved'
      : action === 'modified'
        ? 'food-changed'
        : row.state === 'cancelled'
          ? 'food-cancelled'
          : ['preparing', 'ready', 'collected', 'no-show'].includes(row.state)
            ? (('food-' + row.state) as NotificationKind)
            : undefined;
  if (kind)
    await notify(
      tx,
      row.userId,
      kind,
      'food:' + row.id + ':' + commandKey,
      { editionId: row.editionId },
      { reference: row.reference, reservationId: row.id },
    );
}
async function replay(tx: DbTransaction, row: Reservation, key: string, hash: string) {
  const [e] = await tx
    .select()
    .from(s.foodReservationEvent)
    .where(
      and(
        eq(s.foodReservationEvent.reservationId, row.id),
        eq(s.foodReservationEvent.commandKey, key),
      ),
    );
  if (e && e.requestHash !== hash) throw new AccessError('IDEMPOTENCY_CONFLICT', 409);
  return !!e;
}
export async function reserveFood(actor: Principal, input: unknown, draft = false) {
  participant(actor);
  bookingGate();
  const raw = reservationInput.parse(input),
    d = { ...raw, lines: canonicalLines(raw.lines) },
    hash = foodHash({ draft, ...d });
  await limit('food-reserve:' + actor.user.id, 20);
  return getDb().transaction(async (tx) => {
    await lockFoodEdition(tx, d.editionId);
    const [old] = await tx
      .select()
      .from(s.foodReservation)
      .where(
        and(
          eq(s.foodReservation.editionId, d.editionId),
          eq(s.foodReservation.userId, actor.user.id),
          eq(s.foodReservation.idempotencyKey, d.idempotencyKey),
        ),
      );
    if (old) {
      if (old.requestHash !== hash) throw new AccessError('IDEMPOTENCY_CONFLICT', 409);
      return detail(tx, old);
    }
    await publicFoodEdition(d.editionId, tx, true);
    const config = await settings(tx, d.editionId);
    await eligible(tx, actor, d.editionId, config.eligibility);
    const lines = await makeLines(tx, d.editionId, actor.user.id, d.slotId, d.lines);
    await validateSlot(
      tx,
      d.editionId,
      d.slotId,
      lines.reduce((n, l) => n + l.portions, 0),
    );
    const key = randomBytes(6).toString('hex').toUpperCase(),
      reference = 'R-' + key.match(/.{4}/g)!.join('-');
    const [row] = await tx
      .insert(s.foodReservation)
      .values({
        editionId: d.editionId,
        userId: actor.user.id,
        slotId: d.slotId,
        reference,
        state: draft ? 'draft' : 'reserved',
        note: d.note,
        idempotencyKey: d.idempotencyKey,
        requestHash: hash,
        confirmedAt: draft ? null : new Date(),
      })
      .returning();
    await tx
      .insert(s.foodReservationLine)
      .values(lines.map((l) => ({ ...l, reservationId: row.id })));
    await event(tx, actor, row, draft ? 'drafted' : 'reserved', null, randomUUID(), hash);
    return detail(tx, row);
  });
}
const modifyInput = reservationInput
  .omit({ idempotencyKey: true })
  .extend({
    id: z.uuid(),
    revision: z.number().int().min(0),
    commandKey: z.uuid(),
    confirm: z.boolean().default(true),
  })
  .strict();
export async function modifyFood(actor: Principal, input: unknown) {
  participant(actor);
  bookingGate();
  const d = modifyInput.parse(input),
    hash = foodHash(d);
  await limit('food-modify:' + actor.user.id, 30);
  return getDb().transaction(async (tx) => {
    await lockFoodEdition(tx, d.editionId);
    const old = await ownerRow(tx, actor, d.editionId, d.id);
    if (await replay(tx, old, d.commandKey, hash)) return detail(tx, old);
    if (old.revision !== d.revision) throw new AccessError('CONFLICT', 409);
    const config = await settings(tx, d.editionId),
      oldSlot = await slotFor(tx, d.editionId, old.slotId);
    if (
      !participantCanChange(
        old.state as FoodState,
        oldSlot.data.startsAt,
        config.modifyLeadMinutes,
        new Date(),
      )
    )
      throw new AccessError('FOOD_CHANGE_CLOSED', 409);
    await publicFoodEdition(d.editionId, tx, true);
    await eligible(tx, actor, d.editionId, config.eligibility);
    const lines = await makeLines(tx, d.editionId, actor.user.id, d.slotId, d.lines, old.id);
    await validateSlot(
      tx,
      d.editionId,
      d.slotId,
      lines.reduce((n, l) => n + l.portions, 0),
      old.id,
    );
    const state = old.state === 'reserved' || d.confirm ? 'reserved' : 'draft';
    const [row] = await tx
      .update(s.foodReservation)
      .set({
        slotId: d.slotId,
        note: d.note,
        state,
        confirmedAt: state === 'reserved' ? old.confirmedAt || new Date() : null,
        revision: old.revision + 1,
        updatedAt: new Date(),
      })
      .where(eq(s.foodReservation.id, old.id))
      .returning();
    await tx.delete(s.foodReservationLine).where(eq(s.foodReservationLine.reservationId, old.id));
    await tx
      .insert(s.foodReservationLine)
      .values(lines.map((l) => ({ ...l, reservationId: row.id })));
    await event(
      tx,
      actor,
      row,
      old.state === 'draft' && state === 'reserved' ? 'reserved' : 'modified',
      old.state,
      d.commandKey,
      hash,
    );
    return detail(tx, row);
  });
}
const cancelInput = z
  .object({
    editionId: z.uuid(),
    id: z.uuid(),
    revision: z.number().int().min(0),
    commandKey: z.uuid(),
  })
  .strict();
export async function cancelFood(actor: Principal, input: unknown) {
  participant(actor);
  if (!foodGates().reservations) throw new AccessError('FOOD_RESERVATIONS_CLOSED', 409);
  const d = cancelInput.parse(input),
    hash = foodHash(d);
  return getDb().transaction(async (tx) => {
    await lockFoodEdition(tx, d.editionId);
    const old = await ownerRow(tx, actor, d.editionId, d.id);
    if (await replay(tx, old, d.commandKey, hash)) return detail(tx, old);
    if (old.state === 'cancelled') return detail(tx, old);
    if (old.revision !== d.revision) throw new AccessError('CONFLICT', 409);
    const config = await settings(tx, d.editionId),
      slot = await slotFor(tx, d.editionId, old.slotId);
    if (
      !participantCanChange(
        old.state as FoodState,
        slot.data.startsAt,
        config.cancelLeadMinutes,
        new Date(),
      )
    )
      throw new AccessError('FOOD_CHANGE_CLOSED', 409);
    const [row] = await tx
      .update(s.foodReservation)
      .set({
        state: 'cancelled',
        cancelledAt: new Date(),
        inventoryReleased: true,
        capacityReleased: true,
        revision: old.revision + 1,
        updatedAt: new Date(),
      })
      .where(eq(s.foodReservation.id, old.id))
      .returning();
    await event(tx, actor, row, 'cancelled', old.state, d.commandKey, hash);
    return detail(tx, row);
  });
}
export async function ownFoodOrders(actor: Principal, editionId: string) {
  participant(actor);
  return getDb().transaction(async (tx) => {
    const rows = await tx
      .select()
      .from(s.foodReservation)
      .where(
        and(
          eq(s.foodReservation.editionId, editionId),
          eq(s.foodReservation.userId, actor.user.id),
        ),
      )
      .orderBy(sql`${s.foodReservation.createdAt} desc`)
      .limit(100);
    return Promise.all(rows.map((row) => detail(tx, row)));
  });
}
const command = z
  .object({
    editionId: z.uuid(),
    rows: z
      .array(z.object({ id: z.uuid(), revision: z.number().int().min(0) }).strict())
      .min(1)
      .max(50),
    action: z.enum(['prepare', 'ready', 'collect', 'cancel', 'no-show']),
    commandKey: z.uuid(),
    reason: z.string().trim().max(500).default(''),
    releaseInventory: z.boolean().default(false),
  })
  .strict();
export async function kitchenCommand(actor: Principal, input: unknown) {
  const d = command.parse(input),
    hash = foodHash(d),
    permission =
      d.action === 'collect'
        ? 'food.collect'
        : d.action === 'cancel'
          ? 'food.cancel'
          : 'food.prepare';
  await foodPermit(actor, permission, d.editionId, true);
  if (!foodGates().kitchen) throw new AccessError('FOOD_KITCHEN_CLOSED', 409);
  if (new Set(d.rows.map((r) => r.id)).size !== d.rows.length)
    throw new AccessError('INVALID_INPUT', 400);
  if ((d.action === 'cancel' || d.action === 'no-show') && !d.reason)
    throw new AccessError('REASON_REQUIRED', 400);
  await limit('food-kitchen:' + actor.user.id, 60);
  return getDb().transaction(async (tx) => {
    await lockFoodEdition(tx, d.editionId);
    const config = await settings(tx, d.editionId);
    if (!config.kitchenEnabled) throw new AccessError('FOOD_KITCHEN_CLOSED', 409);
    const result = [];
    for (const item of [...d.rows].sort((a, b) => a.id.localeCompare(b.id))) {
      const [old] = await tx
        .select()
        .from(s.foodReservation)
        .where(and(eq(s.foodReservation.editionId, d.editionId), eq(s.foodReservation.id, item.id)))
        .for('update');
      if (!old) throw new AccessError('NOT_FOUND', 404);
      if (await replay(tx, old, d.commandKey, hash)) {
        result.push({ id: old.id, state: old.state, alreadyApplied: true });
        continue;
      }
      if (d.action === 'collect' && old.state === 'collected') {
        result.push({ id: old.id, state: old.state, alreadyApplied: true });
        continue;
      }
      if (old.revision !== item.revision) throw new AccessError('CONFLICT', 409);
      const next =
        d.action === 'prepare'
          ? 'preparing'
          : d.action === 'collect'
            ? 'collected'
            : d.action === 'cancel'
              ? 'cancelled'
              : d.action;
      const allowed =
        d.action === 'prepare'
          ? old.state === 'reserved'
          : d.action === 'ready'
            ? old.state === 'preparing'
            : d.action === 'collect'
              ? old.state === 'ready'
              : d.action === 'cancel'
                ? ['draft', 'reserved', 'preparing', 'ready'].includes(old.state)
                : ['reserved', 'preparing', 'ready'].includes(old.state);
      if (!allowed) throw new AccessError('FOOD_INVALID_TRANSITION', 409);
      if (d.action === 'no-show') {
        const slot = await slotFor(tx, d.editionId, old.slotId);
        if (Date.now() < slot.endsAt.getTime()) throw new AccessError('FOOD_SLOT_NOT_ENDED', 409);
      }
      const releases =
        d.action === 'cancel' && (['draft', 'reserved'].includes(old.state) || d.releaseInventory);
      const [row] = await tx
        .update(s.foodReservation)
        .set({
          state: next,
          revision: old.revision + 1,
          updatedAt: new Date(),
          preparedAt: next === 'preparing' ? new Date() : old.preparedAt,
          readyAt: next === 'ready' ? new Date() : old.readyAt,
          collectedAt: next === 'collected' ? new Date() : old.collectedAt,
          collectedBy: next === 'collected' ? actor.user.id : old.collectedBy,
          cancelledAt: next === 'cancelled' ? new Date() : old.cancelledAt,
          inventoryReleased: releases || old.inventoryReleased,
          capacityReleased: releases || old.capacityReleased,
        })
        .where(eq(s.foodReservation.id, old.id))
        .returning();
      await event(
        tx,
        actor,
        row,
        'kitchen-' + d.action,
        old.state,
        d.commandKey,
        hash,
        d.reason || undefined,
      );
      await foodAudit(tx, actor, 'food.kitchen-' + d.action, d.editionId, row.id);
      result.push({ id: row.id, state: row.state, revision: row.revision, alreadyApplied: false });
    }
    return result;
  });
}
