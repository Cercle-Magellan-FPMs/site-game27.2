import { and, eq, isNull, sql } from 'drizzle-orm';
import { randomUUID } from 'node:crypto';
import { getDb, type DbTransaction as Tx } from '../db';
import * as s from '../db/schema';
import { AccessError, requireRecent, type Principal } from '../auth/context';
import { authorize } from '../services/permissions';
import { lockEdition } from '../participation/lock';
import { liveUser } from '../participation/common';
import { notify } from '../participation/notifications';
import { editionInput, tournamentInput } from '../cms/model';
import {
  paymentConfigInput,
  money,
  signedMoney,
  reason,
  deriveFinancialState,
  splitTeamCents,
  type PaymentConfig,
} from './model';
export type Executor = Tx | ReturnType<typeof getDb>;
export const gate = (name: 'PAYMENTS' | 'TICKETING' | 'CHECK_IN') =>
  process.env[name + '_ENABLED'] === 'true' && process.env.REAL_DATA_COLLECTION_ENABLED === 'true';
export async function configuration(tx: Executor, editionId: string) {
  const [r] = await tx
    .select()
    .from(s.paymentConfiguration)
    .where(eq(s.paymentConfiguration.editionId, editionId));
  return { revision: r?.revision || 0, data: paymentConfigInput.parse(r?.data || {}) };
}
export async function financePermit(
  actor: Principal,
  permission: string,
  editionId: string,
  sensitive = false,
) {
  await authorize(actor, permission, { editionId });
  if (sensitive) requireRecent(actor);
}
export async function financialAudit(
  tx: Tx,
  actor: Principal | null,
  action: string,
  editionId: string,
  id: string,
  why?: string,
) {
  await tx.insert(s.auditEvent).values({
    actorId: actor?.user.id,
    action: 'finance.' + action,
    resourceId: id,
    editionId,
    reason: why,
  });
}
export async function financialWork<T>(
  actor: Principal,
  editionId: string,
  permission: string,
  work: (tx: Tx, c: PaymentConfig) => Promise<T>,
) {
  await financePermit(actor, permission, editionId, true);
  return getDb().transaction(async (tx) => {
    await lockEdition(tx, editionId);
    await liveUser(tx, actor.user.id);
    const c = (await configuration(tx, editionId)).data;
    if (!gate('PAYMENTS') || !c.paymentsEnabled) throw new AccessError('PAYMENTS_DISABLED', 409);
    return work(tx, c);
  });
}
export async function saveConfiguration(
  actor: Principal,
  editionId: string,
  input: unknown,
  revision: number,
  confirmBankChange = false,
) {
  await financePermit(actor, 'finance.configure', editionId, true);
  const data = paymentConfigInput.parse(input);
  return getDb().transaction(async (tx) => {
    await lockEdition(tx, editionId);
    const old = await configuration(tx, editionId);
    if (old.revision !== revision) throw new AccessError('REVISION_CONFLICT', 409);
    const bankChanged =
      old.data.iban !== data.iban ||
      old.data.beneficiary !== data.beneficiary ||
      old.data.bic !== data.bic;
    if (bankChanged && !confirmBankChange)
      throw new AccessError('BANK_CHANGE_CONFIRMATION_REQUIRED', 409);
    const [r] = await tx
      .insert(s.paymentConfiguration)
      .values({ editionId, data, updatedBy: actor.user.id })
      .onConflictDoUpdate({
        target: s.paymentConfiguration.editionId,
        set: { data, revision: revision + 1, updatedBy: actor.user.id, updatedAt: new Date() },
      })
      .returning();
    await financialAudit(
      tx,
      actor,
      bankChanged ? 'bank-changed' : 'configuration-saved',
      editionId,
      editionId,
    );
    await reconcileEdition(tx, editionId, actor);
    return r;
  });
}
export async function balance(tx: Executor, orderId: string) {
  const [o] = await tx.select().from(s.financialOrder).where(eq(s.financialOrder.id, orderId));
  if (!o) throw new AccessError('NOT_FOUND', 404);
  const sum = async (table: any, amount: any, condition: any) =>
    (
      await tx
        .select({ n: sql<number>`coalesce(sum(${amount}),0)::bigint` })
        .from(table)
        .where(condition)
    )[0].n;
  const items = Number(
      await sum(s.orderItem, s.orderItem.amountCents, eq(s.orderItem.orderId, orderId)),
    ),
    adjusted = Number(
      await sum(
        s.financialAdjustment,
        s.financialAdjustment.amountCents,
        eq(s.financialAdjustment.orderId, orderId),
      ),
    ),
    paid = Number(
      await sum(
        s.paymentAllocation,
        s.paymentAllocation.amountCents,
        eq(s.paymentAllocation.orderId, orderId),
      ),
    ),
    refunded = Number(
      await sum(
        s.refund,
        s.refund.amountCents,
        and(eq(s.refund.orderId, orderId), eq(s.refund.state, 'executed')),
      ),
    );
  return {
    order: o,
    ...deriveFinancialState(Math.max(0, items + adjusted), paid, refunded, o.pricingComplete),
  };
}
async function editionPrice(tx: Executor, id: string) {
  const [r] = await tx.select().from(s.cmsResource).where(eq(s.cmsResource.id, id));
  if (!r?.published) throw new AccessError('NOT_FOUND', 404);
  return editionInput.parse(r.published);
}
// One edition lock protects ledger changes, allocation capacities and participant mutations.
export async function reconcileEdition(tx: Tx, editionId: string, actor: Principal | null = null) {
  const c = (await configuration(tx, editionId)).data;
  // Revocations are never dependent on a billing feature gate.
  const tickets = await tx
    .select()
    .from(s.ticket)
    .where(and(eq(s.ticket.editionId, editionId), eq(s.ticket.state, 'valid')));
  for (const ticket of tickets) {
    const [r] = await tx
      .select()
      .from(s.eventRegistration)
      .innerJoin(s.user, eq(s.user.id, s.eventRegistration.userId))
      .where(
        and(
          eq(s.eventRegistration.editionId, editionId),
          eq(s.eventRegistration.userId, ticket.userId),
        ),
      );
    if (
      !r ||
      r.event_registration.state !== 'accepted' ||
      r.app_user.disabledAt ||
      r.app_user.deletionRequestedAt
    ) {
      await tx
        .update(s.ticket)
        .set({ state: 'revoked', revokedAt: new Date() })
        .where(eq(s.ticket.id, ticket.id));
      await financialAudit(tx, actor, 'ticket-invalidated', editionId, ticket.id);
      await notify(
        tx,
        ticket.userId,
        'ticket-revoked',
        'ticket-invalid:' + ticket.id + ':' + ticket.generation,
        { editionId },
      );
    }
  }
  if (!gate('PAYMENTS') || !c.paymentsEnabled) return;
  const e = await editionPrice(tx, editionId);
  const registrations = await tx
    .select()
    .from(s.eventRegistration)
    .where(eq(s.eventRegistration.editionId, editionId));
  const entries = await tx
    .select()
    .from(s.tournamentEntry)
    .where(
      and(eq(s.tournamentEntry.editionId, editionId), eq(s.tournamentEntry.state, 'accepted')),
    );
  const charges = new Map<
    string,
    Map<string, { amountCents: number; snapshot: Record<string, any>; tournamentId: string }>
  >();
  const includes = new Set<string>();
  const unpriced = new Set<string>();
  for (const entry of entries) {
    const players = await tx
      .select()
      .from(s.entryPlayer)
      .where(and(eq(s.entryPlayer.entryId, entry.id), isNull(s.entryPlayer.withdrawnAt)));
    let [quote] = await tx
      .select()
      .from(s.tournamentPriceSnapshot)
      .where(eq(s.tournamentPriceSnapshot.entryId, entry.id));
    if (!quote) {
      const [r] = await tx
        .select()
        .from(s.cmsResource)
        .where(eq(s.cmsResource.id, entry.tournamentId));
      const d = r?.published ? tournamentInput.parse(r.published) : null;
      if (
        !d ||
        !d.feeApproved ||
        d.proposedFeeCents === null ||
        (players.some((p) => p.position === 'substitute') && d.substituteFeeCents === null)
      ) {
        for (const p of players) unpriced.add(p.userId);
        continue;
      }
      [quote] = await tx
        .insert(s.tournamentPriceSnapshot)
        .values({
          editionId,
          tournamentId: entry.tournamentId,
          entryId: entry.id,
          data: {
            name: d.name,
            priceCents: d.proposedFeeCents,
            mode: d.feeMode,
            substituteFeeCents: d.substituteFeeCents || 0,
            includesAdmission: d.proposedFeeCents > 0 || d.freeAdmissionIncluded,
          },
        })
        .returning();
    }
    const d = quote.data,
      starters = players.filter((p) => p.position === 'starter').map((p) => p.userId),
      shares = new Map(
        splitTeamCents(d.priceCents, starters).map((p) => [p.userId, p.amountCents]),
      );
    for (const p of players) {
      const amount =
        p.position === 'substitute'
          ? d.substituteFeeCents
          : d.mode === 'team'
            ? shares.get(p.userId) || 0
            : d.priceCents;
      const admissionIncluded = !!d.includesAdmission || amount > 0;
      if (admissionIncluded) includes.add(p.userId);
      if (!charges.has(p.userId)) charges.set(p.userId, new Map());
      charges.get(p.userId)!.set('entry:' + entry.id, {
        amountCents: amount,
        tournamentId: entry.tournamentId,
        snapshot: {
          ...d,
          includesAdmission: admissionIncluded,
          entryId: entry.id,
          position: p.position,
          teamShare: d.mode === 'team',
        },
      });
    }
  }
  for (const registration of registrations) {
    let [o] = await tx
      .select()
      .from(s.financialOrder)
      .where(
        and(
          eq(s.financialOrder.editionId, editionId),
          eq(s.financialOrder.userId, registration.userId),
        ),
      );
    const active = registration.state === 'accepted';
    if (!o && !active) continue;
    if (!o)
      [o] = await tx
        .insert(s.financialOrder)
        .values({
          editionId,
          userId: registration.userId,
          currency: e.currency,
          reference: 'GAME-' + randomUUID().replace(/-/g, '').toUpperCase(),
          deadline: c.paymentDays ? new Date(Date.now() + c.paymentDays * 86400000) : null,
        })
        .returning();
    if (o.currency !== e.currency) throw new AccessError('CURRENCY_FROZEN', 409);
    const desired = active
      ? new Map(charges.get(registration.userId) || [])
      : new Map<string, any>();
    let complete = !active || !unpriced.has(registration.userId);
    if (active && !includes.has(registration.userId)) {
      if (e.priceCents === null) complete = false;
      else
        desired.set('general', {
          amountCents: e.priceCents,
          snapshot: { name: e.name, kind: 'general' },
          tournamentId: null,
        });
    }
    const existing = await tx.select().from(s.orderItem).where(eq(s.orderItem.orderId, o.id));
    for (const [source, target] of desired) {
      if (!existing.some((i) => i.sourceKey === source)) {
        const [item] = await tx
          .insert(s.orderItem)
          .values({ editionId, orderId: o.id, sourceKey: source, ...target })
          .returning();
        existing.push(item);
        await financialAudit(tx, actor, 'obligation-created', editionId, item.id);
      }
    }
    for (const item of existing) {
      const adjustments = await tx
        .select()
        .from(s.financialAdjustment)
        .where(
          and(eq(s.financialAdjustment.itemId, item.id), eq(s.financialAdjustment.kind, 'tariff')),
        );
      const current = item.amountCents + adjustments.reduce((n, a) => n + a.amountCents, 0),
        target = desired.has(item.sourceKey)
          ? item.sourceKey === 'general'
            ? item.amountCents
            : desired.get(item.sourceKey)!.amountCents
          : 0;
      if (
        current !== target &&
        target === 0 &&
        item.sourceKey.startsWith('entry:') &&
        c.cancellationPolicy === 'retain'
      )
        continue;
      if (current !== target) {
        const [a] = await tx
          .insert(s.financialAdjustment)
          .values({
            editionId,
            orderId: o.id,
            itemId: item.id,
            amountCents: target - current,
            kind: 'tariff',
            idempotencyKey: randomUUID(),
            reason: 'Participation changed; frozen tariff compensation',
            actorId: actor?.user.id,
          })
          .returning();
        await financialAudit(tx, actor, 'tariff-adjusted', editionId, a.id);
        await notify(tx, o.userId, 'financial-adjustment', 'adjustment:' + a.id, { editionId });
      }
    }
    await tx
      .update(s.financialOrder)
      .set({ pricingComplete: complete })
      .where(eq(s.financialOrder.id, o.id));
    if (!existing.length || existing.some((i) => i.createdAt.getTime() >= Date.now() - 1000))
      await notify(tx, o.userId, 'amount-due', 'order-created:' + o.id, { editionId });
  }
}
export async function refreshFinances(actor: Principal, editionId: string) {
  return financialWork(actor, editionId, 'finance.manage', async (tx) =>
    reconcileEdition(tx, editionId, actor),
  );
}
export async function receivePayment(
  actor: Principal,
  editionId: string,
  input: {
    amountCents: number;
    method: 'bank' | 'cash';
    reference: string;
    receivedAt: string;
    idempotencyKey: string;
    reason: string;
  },
) {
  money.min(1).parse(input.amountCents);
  reason.parse(input.reason);
  if (
    !input.reference.trim() ||
    input.reference.length > 140 ||
    !Number.isFinite(Date.parse(input.receivedAt))
  )
    throw new AccessError('INVALID_PAYMENT', 400);
  return financialWork(actor, editionId, 'finance.manage', async (tx, c) => {
    const [old] = await tx
      .select()
      .from(s.paymentTransaction)
      .where(
        and(
          eq(s.paymentTransaction.editionId, editionId),
          eq(s.paymentTransaction.idempotencyKey, input.idempotencyKey),
        ),
      );
    if (old) {
      if (
        old.amountCents !== input.amountCents ||
        old.reference !== input.reference ||
        old.method !== input.method
      )
        throw new AccessError('IDEMPOTENCY_CONFLICT', 409);
      return old;
    }
    if (!c.methods.includes(input.method)) throw new AccessError('PAYMENT_METHOD_DISABLED', 409);
    const e = await editionPrice(tx, editionId);
    const [r] = await tx
      .insert(s.paymentTransaction)
      .values({
        ...input,
        editionId,
        actorId: actor.user.id,
        currency: e.currency,
        receivedAt: new Date(input.receivedAt),
      })
      .returning();
    await financialAudit(tx, actor, 'payment-received', editionId, r.id);
    return r;
  });
}
export async function allocatePayment(
  actor: Principal,
  editionId: string,
  input: { transactionId: string; orderId: string; amountCents: number; idempotencyKey: string },
) {
  money.min(1).parse(input.amountCents);
  return financialWork(actor, editionId, 'finance.manage', async (tx, c) => {
    const [old] = await tx
      .select()
      .from(s.paymentAllocation)
      .where(
        and(
          eq(s.paymentAllocation.editionId, editionId),
          eq(s.paymentAllocation.idempotencyKey, input.idempotencyKey),
        ),
      );
    if (old) {
      if (
        old.transactionId !== input.transactionId ||
        old.orderId !== input.orderId ||
        old.amountCents !== input.amountCents
      )
        throw new AccessError('IDEMPOTENCY_CONFLICT', 409);
      return old;
    }
    const [t] = await tx
      .select()
      .from(s.paymentTransaction)
      .where(
        and(
          eq(s.paymentTransaction.id, input.transactionId),
          eq(s.paymentTransaction.editionId, editionId),
        ),
      );
    const b = await balance(tx, input.orderId);
    if (
      !t ||
      b.order.editionId !== editionId ||
      t.amountCents <= 0 ||
      t.currency !== b.order.currency
    )
      throw new AccessError('INVALID_SCOPE', 400);
    const allocations = await tx
      .select()
      .from(s.paymentAllocation)
      .where(eq(s.paymentAllocation.transactionId, t.id));
    const [reversed] = await tx
      .select()
      .from(s.paymentTransaction)
      .where(eq(s.paymentTransaction.reversesId, t.id));
    if (
      reversed ||
      allocations.reduce((n, a) => n + a.amountCents, 0) + input.amountCents > t.amountCents
    )
      throw new AccessError('PAYMENT_ALREADY_ALLOCATED', 409);
    if (!c.collectivePayments && allocations.some((a) => a.orderId !== input.orderId))
      throw new AccessError('COLLECTIVE_PAYMENTS_DISABLED', 409);
    if (!c.partialPayments && input.amountCents < b.balanceCents)
      throw new AccessError('PARTIAL_PAYMENTS_DISABLED', 409);
    const [a] = await tx
      .insert(s.paymentAllocation)
      .values({ ...input, editionId, actorId: actor.user.id })
      .returning();
    await financialAudit(tx, actor, 'payment-allocated', editionId, a.id);
    await notify(tx, b.order.userId, 'payment-confirmed', 'allocation:' + a.id, { editionId });
    return a;
  });
}
export async function adjustOrder(
  actor: Principal,
  editionId: string,
  input: {
    orderId: string;
    amountCents: number;
    kind: 'discount' | 'waiver' | 'correction';
    reason: string;
    idempotencyKey: string;
  },
) {
  signedMoney.parse(input.amountCents);
  reason.parse(input.reason);
  return financialWork(actor, editionId, 'finance.adjust', async (tx, c) => {
    const [old] = await tx
      .select()
      .from(s.financialAdjustment)
      .where(
        and(
          eq(s.financialAdjustment.editionId, editionId),
          eq(s.financialAdjustment.idempotencyKey, input.idempotencyKey),
        ),
      );
    if (old) {
      if (
        old.orderId !== input.orderId ||
        old.amountCents !== input.amountCents ||
        old.kind !== input.kind
      )
        throw new AccessError('IDEMPOTENCY_CONFLICT', 409);
      return old;
    }
    const b = await balance(tx, input.orderId);
    if (input.kind === 'correction') await authorize(actor, 'finance.configure', { editionId });
    if (input.kind === 'waiver' && input.amountCents !== -b.dueCents)
      throw new AccessError('ADJUSTMENT_NOT_ALLOWED', 409);
    if (b.order.editionId !== editionId) throw new AccessError('NOT_FOUND', 404);
    if (
      (input.kind === 'waiver' && !c.allowWaivers) ||
      (input.kind === 'discount' &&
        (-input.amountCents > c.discountLimitCents || input.amountCents > 0))
    )
      throw new AccessError('ADJUSTMENT_NOT_ALLOWED', 409);
    if (b.dueCents + input.amountCents < 0) throw new AccessError('INVALID_AMOUNT', 400);
    const [a] = await tx
      .insert(s.financialAdjustment)
      .values({ ...input, editionId, actorId: actor.user.id })
      .returning();
    await financialAudit(tx, actor, 'adjustment-created', editionId, a.id);
    await notify(
      tx,
      b.order.userId,
      input.kind === 'waiver' ? 'waiver-granted' : 'financial-adjustment',
      'adjustment:' + a.id,
      { editionId },
    );
    return a;
  });
}
export async function requestRefund(
  actor: Principal,
  editionId: string,
  input: { orderId: string; amountCents: number; reason: string; idempotencyKey: string },
) {
  money.min(1).parse(input.amountCents);
  reason.parse(input.reason);
  return getDb().transaction(async (tx) => {
    await lockEdition(tx, editionId);
    const c = (await configuration(tx, editionId)).data;
    if (!gate('PAYMENTS') || !c.paymentsEnabled) throw new AccessError('PAYMENTS_DISABLED', 409);
    const b = await balance(tx, input.orderId);
    if (b.order.editionId !== editionId) throw new AccessError('NOT_FOUND', 404);
    if (b.order.userId !== actor.user.id)
      await financePermit(actor, 'finance.refund', editionId, true);
    const [old] = await tx
      .select()
      .from(s.refund)
      .where(and(eq(s.refund.editionId, editionId), eq(s.refund.requestKey, input.idempotencyKey)));
    if (old) {
      if (old.orderId !== input.orderId || old.amountCents !== input.amountCents)
        throw new AccessError('IDEMPOTENCY_CONFLICT', 409);
      return old;
    }
    if (input.amountCents > b.netPaidCents) throw new AccessError('REFUND_EXCEEDS_PAID', 409);
    const [r] = await tx
      .insert(s.refund)
      .values({
        editionId,
        orderId: input.orderId,
        amountCents: input.amountCents,
        reason: input.reason,
        requestKey: input.idempotencyKey,
        requestedBy: actor.user.id,
      })
      .returning();
    await financialAudit(tx, actor, 'refund-requested', editionId, r.id);
    return r;
  });
}
export async function decideRefund(
  actor: Principal,
  editionId: string,
  input: {
    id: string;
    action: 'approve' | 'reject' | 'execute';
    reason: string;
    idempotencyKey: string;
  },
) {
  reason.parse(input.reason);
  return financialWork(actor, editionId, 'finance.refund', async (tx) => {
    const [r] = await tx
      .select()
      .from(s.refund)
      .where(and(eq(s.refund.id, input.id), eq(s.refund.editionId, editionId)));
    if (!r) throw new AccessError('NOT_FOUND', 404);
    if (r.state === 'executed') {
      if (input.action === 'execute' && r.executionKey === input.idempotencyKey) return r;
      throw new AccessError('REFUND_FINAL', 409);
    }
    if (input.action === 'execute' && r.state !== 'approved')
      throw new AccessError('REFUND_APPROVAL_REQUIRED', 409);
    if (r.state === 'rejected') throw new AccessError('REFUND_FINAL', 409);
    const b = await balance(tx, r.orderId);
    const reserved = await tx
      .select()
      .from(s.refund)
      .where(and(eq(s.refund.orderId, r.orderId), eq(s.refund.state, 'approved')));
    const other = reserved.filter((x) => x.id !== r.id).reduce((n, x) => n + x.amountCents, 0);
    if (input.action !== 'reject' && r.amountCents + other > b.netPaidCents)
      throw new AccessError('REFUND_EXCEEDS_PAID', 409);
    const [updated] = await tx
      .update(s.refund)
      .set({
        state:
          input.action === 'execute'
            ? 'executed'
            : input.action === 'approve'
              ? 'approved'
              : 'rejected',
        decidedBy: actor.user.id,
        ...(input.action === 'execute'
          ? {
              executedAt: new Date(),
              executionKey: input.idempotencyKey,
              executedBy: actor.user.id,
            }
          : {}),
      })
      .where(eq(s.refund.id, r.id))
      .returning();
    await financialAudit(tx, actor, 'refund-' + input.action, editionId, r.id, input.reason);
    if (input.action !== 'reject')
      await notify(
        tx,
        b.order.userId,
        input.action === 'execute' ? 'refund-executed' : 'refund-approved',
        'refund:' + r.id + ':' + input.action,
        { editionId },
      );
    return updated;
  });
}
export async function reversePayment(
  actor: Principal,
  editionId: string,
  id: string,
  why: string,
  key: string,
) {
  reason.parse(why);
  return financialWork(actor, editionId, 'finance.manage', async (tx) => {
    const [t] = await tx
      .select()
      .from(s.paymentTransaction)
      .where(and(eq(s.paymentTransaction.id, id), eq(s.paymentTransaction.editionId, editionId)));
    if (!t || t.amountCents <= 0) throw new AccessError('NOT_FOUND', 404);
    const [old] = await tx
      .select()
      .from(s.paymentTransaction)
      .where(eq(s.paymentTransaction.reversesId, id));
    if (old) {
      if (old.idempotencyKey !== key) throw new AccessError('ALREADY_REVERSED', 409);
      return old;
    }
    const allocations = await tx
      .select()
      .from(s.paymentAllocation)
      .where(eq(s.paymentAllocation.transactionId, id));
    for (const a of allocations) {
      const b = await balance(tx, a.orderId);
      if (b.netPaidCents < a.amountCents) throw new AccessError('REFUND_PREVENTS_REVERSAL', 409);
    }
    const [r] = await tx
      .insert(s.paymentTransaction)
      .values({
        editionId,
        amountCents: -t.amountCents,
        currency: t.currency,
        method: 'correction',
        reference: t.reference,
        receivedAt: new Date(),
        actorId: actor.user.id,
        reason: why,
        idempotencyKey: key,
        reversesId: id,
      })
      .returning();
    for (const a of allocations)
      await tx.insert(s.paymentAllocation).values({
        editionId,
        transactionId: r.id,
        orderId: a.orderId,
        amountCents: -a.amountCents,
        idempotencyKey: randomUUID(),
        actorId: actor.user.id,
      });
    await financialAudit(tx, actor, 'payment-reversed', editionId, r.id);
    return r;
  });
}

export async function markFinancialException(
  actor: Principal,
  editionId: string,
  id: string,
  state: 'none' | 'review' | 'dispute',
  why: string,
) {
  reason.parse(why);
  return financialWork(actor, editionId, 'finance.adjust', async (tx) => {
    const b = await balance(tx, id);
    if (b.order.editionId !== editionId) throw new AccessError('NOT_FOUND', 404);
    await tx
      .update(s.financialOrder)
      .set({ exceptionState: state, exceptionReason: why })
      .where(eq(s.financialOrder.id, id));
    await financialAudit(tx, actor, 'exception-' + state, editionId, id, why);
  });
}
