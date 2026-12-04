import { and, eq, ilike, or, sql, asc } from 'drizzle-orm';
import { z } from 'zod';
import { getDb } from '../db';
import * as s from '../db/schema';
import type { Principal } from '../auth/context';
import { foodPermit, foodAudit } from './common';
import { csvCell } from '../participation/admin';
import { foodStates } from './model';
const filters = z
  .object({
    editionId: z.uuid(),
    slotId: z.uuid().optional(),
    state: z.enum(foodStates).optional(),
    q: z.string().trim().max(80).default(''),
    page: z.number().int().min(1).max(10000).default(1),
    late: z.boolean().default(false),
  })
  .strict();
function where(d: z.infer<typeof filters>) {
  const query = '%' + d.q.replace(/[\\%_]/g, '\\$&') + '%';
  return and(
    eq(s.foodReservation.editionId, d.editionId),
    d.slotId ? eq(s.foodReservation.slotId, d.slotId) : undefined,
    d.state ? eq(s.foodReservation.state, d.state) : sql`${s.foodReservation.state}<>'draft'`,
    d.q
      ? or(
          ilike(s.foodReservation.reference, query),
          ilike(s.profile.nickname, query),
          ilike(s.profile.username, query),
        )
      : undefined,
    d.late
      ? and(
          sql`${s.foodSlot.endsAt}<now()`,
          sql`${s.foodReservation.state} in ('reserved','preparing','ready')`,
        )
      : undefined,
  );
}
export async function kitchenOrders(actor: Principal, input: unknown) {
  const d = filters.parse(input);
  await foodPermit(actor, 'food.read', d.editionId);
  const db = getDb(),
    base = db
      .select({ count: sql<number>`count(*)::integer` })
      .from(s.foodReservation)
      .innerJoin(
        s.foodSlot,
        and(
          eq(s.foodSlot.id, s.foodReservation.slotId),
          eq(s.foodSlot.editionId, s.foodReservation.editionId),
        ),
      )
      .leftJoin(s.profile, eq(s.profile.userId, s.foodReservation.userId));
  const [{ count }] = await base.where(where(d));
  const rows = await db
    .select({
      id: s.foodReservation.id,
      reference: s.foodReservation.reference,
      state: s.foodReservation.state,
      note: s.foodReservation.note,
      revision: s.foodReservation.revision,
      slotId: s.foodReservation.slotId,
      slot: s.foodSlot.data,
      createdAt: s.foodReservation.createdAt,
      nickname: s.profile.nickname,
      username: s.profile.username,
      avatarKey: s.profile.avatarKey,
      avatarUserId: s.profile.userId,
    })
    .from(s.foodReservation)
    .innerJoin(
      s.foodSlot,
      and(
        eq(s.foodSlot.id, s.foodReservation.slotId),
        eq(s.foodSlot.editionId, s.foodReservation.editionId),
      ),
    )
    .leftJoin(s.profile, eq(s.profile.userId, s.foodReservation.userId))
    .where(where(d))
    .orderBy(asc(s.foodSlot.startsAt), asc(s.foodReservation.createdAt), asc(s.foodReservation.id))
    .limit(25)
    .offset((d.page - 1) * 25);
  const result = [];
  for (const row of rows) {
    const lines = await db
      .select({
        productId: s.foodReservationLine.productId,
        quantity: s.foodReservationLine.quantity,
        portions: s.foodReservationLine.portions,
        snapshot: s.foodReservationLine.snapshot,
      })
      .from(s.foodReservationLine)
      .where(
        and(
          eq(s.foodReservationLine.editionId, d.editionId),
          eq(s.foodReservationLine.reservationId, row.id),
        ),
      );
    const { avatarKey, avatarUserId, ...safe } = row;
    result.push({
      ...safe,
      avatar:
        avatarKey && avatarUserId
          ? '/api/avatar?userId=' + avatarUserId
          : '/images/avatar-default.svg',
      lines,
    });
  }
  return { rows: result, total: count, page: d.page };
}
/** Aggregates the complete filtered queue, rather than only the current UI page. No notes or legal names. */
export async function kitchenTotals(actor: Principal, input: unknown) {
  const d = filters.parse(input);
  await foodPermit(actor, 'food.read', d.editionId);
  const rows = await getDb()
    .select({
      slotId: s.foodReservation.slotId,
      productId: s.foodReservationLine.productId,
      variantId: s.foodReservationLine.variantId,
      snapshot: s.foodReservationLine.snapshot,
      quantity: s.foodReservationLine.quantity,
      portions: s.foodReservationLine.portions,
    })
    .from(s.foodReservation)
    .innerJoin(
      s.foodSlot,
      and(
        eq(s.foodSlot.id, s.foodReservation.slotId),
        eq(s.foodSlot.editionId, s.foodReservation.editionId),
      ),
    )
    .leftJoin(s.profile, eq(s.profile.userId, s.foodReservation.userId))
    .innerJoin(s.foodReservationLine, eq(s.foodReservationLine.reservationId, s.foodReservation.id))
    .where(and(where(d), sql`${s.foodReservation.state} not in ('draft','cancelled','no-show')`));
  const totals = new Map<
    string,
    {
      slotId: string;
      productId: string;
      snapshot: (typeof rows)[number]['snapshot'];
      quantity: number;
      portions: number;
    }
  >();
  for (const row of rows) {
    const key = JSON.stringify([
      row.slotId,
      row.productId,
      row.variantId,
      row.snapshot.productVersion,
      row.snapshot.options.map((o) => o.id).sort(),
    ]);
    const old = totals.get(key);
    if (old) {
      old.quantity += row.quantity;
      old.portions += row.portions;
    } else
      totals.set(key, {
        slotId: row.slotId,
        productId: row.productId,
        snapshot: row.snapshot,
        quantity: row.quantity,
        portions: row.portions,
      });
  }
  return [...totals.values()];
}
export async function exportKitchen(actor: Principal, input: unknown, language: 'fr' | 'en') {
  const d = filters.parse(input);
  await foodPermit(actor, 'food.export', d.editionId, true);
  // Export a bounded queue without contact details, account identifiers or personal notes.
  const lines: string[][] = [];
  let page = 1,
    total = 0;
  do {
    const result = await kitchenOrders(actor, { ...d, page });
    total = result.total;
    if (total > 5000)
      throw new (await import('../auth/context')).AccessError('EXPORT_TOO_LARGE', 422);
    for (const r of result.rows)
      for (const l of r.lines)
        lines.push([
          r.reference,
          r.state,
          r.slot.label[language],
          r.slot.startsAt,
          r.nickname || r.username || '',
          l.snapshot.title[language],
          l.snapshot.variantTitle?.[language] || '',
          l.snapshot.options.map((o) => o.title[language]).join(' / '),
          String(l.quantity),
          String(l.portions),
        ]);
    page++;
  } while ((page - 1) * 25 < total);
  await getDb().transaction((tx) =>
    foodAudit(tx, actor, 'food.exported', d.editionId, d.editionId),
  );
  const header =
    language === 'fr'
      ? [
          'Référence',
          'État',
          'Créneau',
          'Début',
          'Pseudo',
          'Produit',
          'Variante',
          'Options',
          'Quantité',
          'Portions',
        ]
      : [
          'Reference',
          'State',
          'Slot',
          'Start',
          'Nickname',
          'Product',
          'Variant',
          'Options',
          'Quantity',
          'Portions',
        ];
  return '\uFEFF' + [header, ...lines].map((row) => row.map(csvCell).join(',')).join('\r\n');
}
