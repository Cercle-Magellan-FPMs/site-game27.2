import { and, eq, inArray, ilike, or, desc, isNull } from 'drizzle-orm';
import QRCode from 'qrcode';
import { getDb } from '../db';
import * as s from '../db/schema';
import { AccessError, requireRecent, type Principal } from '../auth/context';
import { authorize, effectivePermissions } from '../services/permissions';
import { balance, configuration, financialAudit, gate } from './service';
import { admissionEligibility, attendance, myTicket } from './ticketing';
import { epcPayload } from './model';
import { notify } from '../participation/notifications';
import { lockEdition } from '../participation/lock';
import { financeLabel } from '../../lib/finance-i18n';
import { csvCell } from '../participation/admin';
export async function orderDetail(actor: Principal, id: string) {
  const tx = getDb(),
    b = await balance(tx, id);
  if (b.order.userId !== actor.user.id)
    await authorize(actor, 'finance.read', { editionId: b.order.editionId });
  const items = await tx.select().from(s.orderItem).where(eq(s.orderItem.orderId, id));
  const adjustments = await tx
    .select()
    .from(s.financialAdjustment)
    .where(eq(s.financialAdjustment.orderId, id));
  // Participant receipts expose allocated amounts only, never another payer's transaction reference/total.
  const allocations = await tx
    .select({
      id: s.paymentAllocation.id,
      amountCents: s.paymentAllocation.amountCents,
      createdAt: s.paymentAllocation.createdAt,
      method: s.paymentTransaction.method,
    })
    .from(s.paymentAllocation)
    .innerJoin(s.paymentTransaction, eq(s.paymentAllocation.transactionId, s.paymentTransaction.id))
    .where(eq(s.paymentAllocation.orderId, id));
  const refunds = await tx
    .select({
      id: s.refund.id,
      state: s.refund.state,
      amountCents: s.refund.amountCents,
      createdAt: s.refund.createdAt,
      executedAt: s.refund.executedAt,
    })
    .from(s.refund)
    .where(eq(s.refund.orderId, id));
  const c = (await configuration(tx, b.order.editionId)).data;
  let qr: string | null = null;
  const bank =
    gate('PAYMENTS') &&
    c.paymentsEnabled &&
    c.methods.includes('bank') &&
    !!c.iban &&
    !!c.beneficiary;
  if (bank && b.balanceCents > 0)
    try {
      qr = await QRCode.toDataURL(
        epcPayload({
          iban: c.iban,
          bic: c.bic,
          beneficiary: c.beneficiary,
          amountCents: b.balanceCents,
          reference: b.order.reference,
          currency: b.order.currency,
        }),
        { errorCorrectionLevel: 'M', margin: 4 },
      );
    } catch {
      /* Explicitly unavailable, not a non-compliant QR fallback. */
    }
  const acceptedPlayers = await tx
    .select({ entryId: s.entryPlayer.entryId })
    .from(s.entryPlayer)
    .innerJoin(s.tournamentEntry, eq(s.tournamentEntry.id, s.entryPlayer.entryId))
    .where(
      and(
        eq(s.entryPlayer.userId, b.order.userId),
        eq(s.entryPlayer.editionId, b.order.editionId),
        isNull(s.entryPlayer.withdrawnAt),
        eq(s.tournamentEntry.state, 'accepted'),
      ),
    );
  const acceptedIds = new Set(acceptedPlayers.map((p) => p.entryId));
  return {
    ...b,
    items,
    adjustments,
    allocations,
    refunds,
    instructions: bank
      ? {
          beneficiary: c.beneficiary,
          iban: c.iban,
          bic: c.bic,
          reference: b.order.reference,
          instructions: c.instructions,
          deadline: b.order.deadline,
          qr,
        }
      : null,
    refundConditions: c.refundConditions,
    admissionIncluded: items.some(
      (i) => i.snapshot.includesAdmission && acceptedIds.has(String(i.snapshot.entryId)),
    ),
  };
}
export async function myFinances(actor: Principal) {
  const db = getDb(),
    registrations = await db
      .select({ editionId: s.eventRegistration.editionId, name: s.edition.name })
      .from(s.eventRegistration)
      .innerJoin(s.edition, eq(s.edition.id, s.eventRegistration.editionId))
      .where(eq(s.eventRegistration.userId, actor.user.id));
  const result = [];
  for (const r of registrations) {
    const [o] = await db
      .select()
      .from(s.financialOrder)
      .where(
        and(
          eq(s.financialOrder.editionId, r.editionId),
          eq(s.financialOrder.userId, actor.user.id),
        ),
      );
    result.push({
      ...r,
      order: o ? await orderDetail(actor, o.id) : null,
      ticket: await myTicket(actor, r.editionId),
    });
  }
  return result;
}
export async function financialList(
  actor: Principal,
  editionId: string,
  options: {
    q?: string;
    state?: string;
    tournamentId?: string;
    method?: string;
    page?: number;
  } = {},
) {
  await authorize(actor, 'finance.read', { editionId });
  const db = getDb();
  let rows = await db
    .select({
      o: s.financialOrder,
      firstName: s.user.firstName,
      lastName: s.user.lastName,
      nickname: s.profile.nickname,
    })
    .from(s.financialOrder)
    .innerJoin(s.user, eq(s.user.id, s.financialOrder.userId))
    .leftJoin(s.profile, eq(s.profile.userId, s.user.id))
    .where(eq(s.financialOrder.editionId, editionId))
    .orderBy(s.financialOrder.reference)
    .limit(10001);
  if (rows.length > 10000) throw new AccessError('REFINE_SEARCH', 409);
  const balances = await Promise.all(
    rows.map(async (r) => ({ ...r, ...(await balance(db, r.o.id)) })),
  );
  const transactions = await db
    .select()
    .from(s.paymentTransaction)
    .where(eq(s.paymentTransaction.editionId, editionId))
    .orderBy(desc(s.paymentTransaction.receivedAt));
  const allocations = await db
    .select()
    .from(s.paymentAllocation)
    .where(eq(s.paymentAllocation.editionId, editionId));
  const refunds = await db.select().from(s.refund).where(eq(s.refund.editionId, editionId));
  const used = new Map<string, number>();
  for (const a of allocations)
    used.set(a.transactionId, (used.get(a.transactionId) || 0) + a.amountCents);
  const unmatched = transactions
    .filter(
      (t) =>
        t.amountCents > 0 &&
        !transactions.some((r) => r.reversesId === t.id) &&
        t.amountCents > (used.get(t.id) || 0),
    )
    .map((t) => ({ ...t, unallocatedCents: t.amountCents - (used.get(t.id) || 0) }));
  const methodOrderIds = options.method
    ? new Set(
        allocations
          .filter((a) =>
            transactions.some((t) => t.id === a.transactionId && t.method === options.method),
          )
          .map((a) => a.orderId),
      )
    : null;
  const tournamentOrderIds = options.tournamentId
    ? new Set(
        (
          await db
            .select({ orderId: s.orderItem.orderId })
            .from(s.orderItem)
            .where(
              and(
                eq(s.orderItem.editionId, editionId),
                eq(s.orderItem.tournamentId, options.tournamentId),
              ),
            )
        ).map((i) => i.orderId),
      )
    : null;
  const q = options.q?.toLowerCase() || '';
  const filtered = balances.filter(
    (r) =>
      (!q ||
        [r.firstName, r.lastName, r.nickname, r.order.reference].some((x) =>
          x?.toLowerCase().includes(q),
        )) &&
      (!options.state || r.state === options.state) &&
      (!methodOrderIds || methodOrderIds.has(r.order.id)) &&
      (!tournamentOrderIds || tournamentOrderIds.has(r.order.id)),
  );
  const sum = (key: 'dueCents' | 'balanceCents' | 'overpaidCents') =>
    balances.reduce((n, b) => n + b[key], 0);
  const received = transactions.reduce((n, t) => n + t.amountCents, 0),
    refunded = refunds.filter((r) => r.state === 'executed').reduce((n, r) => n + r.amountCents, 0);
  const byMethod = Object.fromEntries(
    ['bank', 'cash', 'correction'].map((method) => [
      method,
      transactions.filter((t) => t.method === method).reduce((n, t) => n + t.amountCents, 0),
    ]),
  );
  const timeline: Record<string, number> = {};
  for (const t of transactions) {
    const day = t.receivedAt.toISOString().slice(0, 10);
    timeline[day] = (timeline[day] || 0) + t.amountCents;
  }
  const items = await db.select().from(s.orderItem).where(eq(s.orderItem.editionId, editionId));
  const adjustments = await db
    .select()
    .from(s.financialAdjustment)
    .where(eq(s.financialAdjustment.editionId, editionId));
  const breakdown = { general: 0, tournaments: 0 };
  for (const i of items) {
    breakdown[i.sourceKey === 'general' ? 'general' : 'tournaments'] +=
      i.amountCents +
      adjustments.filter((a) => a.itemId === i.id).reduce((n, a) => n + a.amountCents, 0);
  }
  const page = options.page || 1;
  return {
    rows: filtered.slice((page - 1) * 25, page * 25),
    total: filtered.length,
    page,
    stats: {
      dueCents: sum('dueCents'),
      receivedCents: received,
      refundedCents: refunded,
      netReceivedCents: received - refunded,
      balanceCents: sum('balanceCents'),
      overpaidCents: sum('overpaidCents'),
      unallocatedCents: unmatched.reduce((n, t) => n + t.unallocatedCents, 0),
      paid: balances.filter((b) => b.state === 'paid').length,
      partial: balances.filter((b) => b.state === 'partially_paid').length,
      waivers: adjustments.filter((a) => a.kind === 'waiver').length,
      byMethod,
      timeline,
      breakdown,
    },
    transactions: transactions
      .filter(
        (t) =>
          (!q || t.reference.toLowerCase().includes(q)) &&
          (!options.method || t.method === options.method),
      )
      .slice(0, 100),
    unmatched: unmatched.slice(0, 100),
    refunds: refunds.slice(0, 100),
  };
}
export async function searchAdmission(actor: Principal, editionId: string, q: string, page = 1) {
  await authorize(actor, 'checkin.read', { editionId });
  if (q.trim().length < 2) return { rows: [], page };
  const db = getDb(),
    needle = '%' + q.replace(/[\\%_]/g, '\\$&') + '%';
  const people = await db
    .select({
      userId: s.user.id,
      firstName: s.user.firstName,
      lastName: s.user.lastName,
      nickname: s.profile.nickname,
      ticket: s.ticket.reference,
    })
    .from(s.eventRegistration)
    .innerJoin(s.user, eq(s.eventRegistration.userId, s.user.id))
    .leftJoin(s.profile, eq(s.profile.userId, s.user.id))
    .leftJoin(s.ticket, and(eq(s.ticket.userId, s.user.id), eq(s.ticket.editionId, editionId)))
    .where(
      and(
        eq(s.eventRegistration.editionId, editionId),
        or(
          ilike(s.user.firstName, needle),
          ilike(s.user.lastName, needle),
          ilike(s.profile.nickname, needle),
          ilike(s.ticket.reference, needle),
        ),
      ),
    )
    .orderBy(s.user.lastName, s.user.id)
    .limit(25)
    .offset((page - 1) * 25);
  return {
    rows: await Promise.all(
      people.map(async (p) => ({
        ...p,
        eligibility: await admissionEligibility(db, editionId, p.userId, true),
        arrived: (await attendance(db, editionId, p.userId)).arrived,
      })),
    ),
    page,
  };
}
export async function operationalStats(actor: Principal, editionId: string, tournamentId?: string) {
  await authorize(actor, 'operations.read', { editionId, tournamentId });
  const rights = await effectivePermissions(actor.user.id);
  if (
    !tournamentId &&
    !rights.some(
      (r) =>
        r.permission === 'operations.read' &&
        (r.scope === 'platform' || (r.scope === 'edition' && r.editionId === editionId)),
    )
  )
    throw new AccessError('FORBIDDEN');
  const db = getDb();
  let ids: string[];
  const entries = await db
    .select()
    .from(s.tournamentEntry)
    .where(
      and(
        eq(s.tournamentEntry.editionId, editionId),
        tournamentId ? eq(s.tournamentEntry.tournamentId, tournamentId) : undefined,
        eq(s.tournamentEntry.state, 'accepted'),
      ),
    );
  const players = entries.length
    ? await db
        .select()
        .from(s.entryPlayer)
        .where(
          and(
            inArray(
              s.entryPlayer.entryId,
              entries.map((e) => e.id),
            ),
            isNull(s.entryPlayer.withdrawnAt),
          ),
        )
    : [];
  if (tournamentId) ids = [...new Set(players.map((p) => p.userId))];
  else
    ids = (
      await db
        .select({ id: s.eventRegistration.userId })
        .from(s.eventRegistration)
        .where(eq(s.eventRegistration.editionId, editionId))
    ).map((r) => r.id);
  const people = [];
  for (const id of ids) {
    const [u] = await db
      .select({
        userId: s.user.id,
        firstName: s.user.firstName,
        lastName: s.user.lastName,
        nickname: s.profile.nickname,
      })
      .from(s.user)
      .leftJoin(s.profile, eq(s.profile.userId, s.user.id))
      .where(eq(s.user.id, id));
    const [r] = await db
      .select()
      .from(s.eventRegistration)
      .where(and(eq(s.eventRegistration.userId, id), eq(s.eventRegistration.editionId, editionId)));
    const [o] = await db
      .select()
      .from(s.financialOrder)
      .where(and(eq(s.financialOrder.userId, id), eq(s.financialOrder.editionId, editionId)));
    const b = o ? await balance(db, o.id) : null;
    const a = await attendance(db, editionId, id);
    people.push({
      ...u,
      accepted: r?.state === 'accepted',
      financiallyEligible:
        r?.state === 'accepted' &&
        !!b &&
        b.order.pricingComplete &&
        b.order.exceptionState === 'none' &&
        b.balanceCents === 0,
      arrived: a.arrived,
      lastArrival: a.last?.createdAt,
    });
  }
  const tickets = await db
    .select({ id: s.ticket.id })
    .from(s.ticket)
    .where(and(eq(s.ticket.editionId, editionId), eq(s.ticket.state, 'valid')));
  const arrivalsByDay: Record<string, number> = {};
  const allEvents = await db
    .select()
    .from(s.checkInEvent)
    .where(and(eq(s.checkInEvent.editionId, editionId), eq(s.checkInEvent.action, 'arrive')))
    .orderBy(s.checkInEvent.createdAt);
  const seen = new Set<string>();
  for (const event of allEvents) {
    if (!ids.includes(event.userId) || seen.has(event.userId)) continue;
    seen.add(event.userId);
    const date = event.createdAt.toISOString().slice(0, 10);
    arrivalsByDay[date] = (arrivalsByDay[date] || 0) + 1;
  }
  return {
    arrivalsByDay,
    completeTeamEntries: entries.filter(
      (e) => !!e.teamId && players.filter((p) => p.entryId === e.id).every((p) => !!p.confirmedAt),
    ).length,
    uniqueParticipants: people.length,
    accepted: people.filter((p) => p.accepted).length,
    financiallyEligible: people.filter((p) => p.financiallyEligible).length,
    tickets: tournamentId ? undefined : tickets.length,
    arrived: people.filter((p) => p.arrived).length,
    expectedAbsent: people.filter((p) => p.accepted && !p.arrived).length,
    teamEntries: entries.filter((e) => e.teamId).length,
    tournamentEntries: entries.length,
    people,
    byTournament: entries.reduce(
      (a, e) => ({ ...a, [e.tournamentId]: (a[e.tournamentId] || 0) + 1 }),
      {} as Record<string, number>,
    ),
  };
}
export async function exportFinance(
  actor: Principal,
  editionId: string,
  columns: string[],
  options: Parameters<typeof financialList>[2],
  lang: 'fr' | 'en',
) {
  requireRecent(actor);
  await authorize(actor, 'finance.export', { editionId });
  const allowed = [
    'reference',
    'firstName',
    'lastName',
    'state',
    'dueCents',
    'paidCents',
    'refundedCents',
    'balanceCents',
    'overpaidCents',
  ];
  if (!columns.length || columns.some((c) => !allowed.includes(c)))
    throw new AccessError('INVALID_COLUMNS', 400);
  let page = 1,
    rows: any[] = [];
  while (true) {
    const data = await financialList(actor, editionId, { ...options, page });
    rows.push(...data.rows);
    if (rows.length >= data.total) break;
    page++;
  }
  await getDb().transaction((tx) => financialAudit(tx, actor, 'exported', editionId, editionId));
  const headers: Record<string, string[]> = {
    reference: ['Référence', 'Reference'],
    firstName: ['Prénom', 'First name'],
    lastName: ['Nom', 'Last name'],
    state: ['Statut', 'Status'],
    dueCents: ['Dû (centimes)', 'Due (cents)'],
    paidCents: ['Affecté (centimes)', 'Allocated (cents)'],
    refundedCents: ['Remboursé (centimes)', 'Refunded (cents)'],
    balanceCents: ['Solde (centimes)', 'Balance (cents)'],
    overpaidCents: ['Trop-perçu (centimes)', 'Overpaid (cents)'],
  };
  return (
    '\uFEFF' +
    columns.map((c) => csvCell(headers[c][lang === 'fr' ? 0 : 1])).join(',') +
    '\r\n' +
    rows
      .map((r) =>
        columns
          .map((c) =>
            csvCell(
              c === 'reference'
                ? r.order.reference
                : c === 'state'
                  ? financeLabel(lang, r[c])
                  : r[c],
            ),
          )
          .join(','),
      )
      .join('\r\n')
  );
}
export async function remindPayment(actor: Principal, editionId: string, id: string) {
  await authorize(actor, 'finance.manage', { editionId });
  requireRecent(actor);
  return getDb().transaction(async (tx) => {
    await lockEdition(tx, editionId);
    const b = await balance(tx, id);
    if (b.order.editionId !== editionId) throw new AccessError('NOT_FOUND', 404);
    if (b.balanceCents > 0)
      await notify(
        tx,
        b.order.userId,
        'payment-reminder',
        'payment-reminder:' + id + ':' + new Date().toISOString().slice(0, 10),
        { editionId },
      );
  });
}

export async function exportOperations(
  actor: Principal,
  editionId: string,
  tournamentId: string | undefined,
  columns: string[],
  language: 'fr' | 'en',
) {
  requireRecent(actor);
  await authorize(actor, tournamentId ? 'entry.export' : 'checkin.export', {
    editionId,
    tournamentId,
  });
  const allowed = [
    'firstName',
    'lastName',
    'nickname',
    'accepted',
    'financiallyEligible',
    'arrived',
  ];
  if (!columns.length || columns.some((c) => !allowed.includes(c)))
    throw new AccessError('INVALID_COLUMNS', 400);
  const data = await operationalStats(actor, editionId, tournamentId);
  const headings: Record<string, string[]> = {
    firstName: ['Prénom', 'First name'],
    lastName: ['Nom', 'Last name'],
    nickname: ['Pseudo', 'Nickname'],
    accepted: ['Inscription acceptée', 'Registration accepted'],
    financiallyEligible: ['Financièrement en règle', 'Financially eligible'],
    arrived: ['Arrivé', 'Arrived'],
  };
  await getDb().transaction((tx) =>
    financialAudit(tx, actor, 'attendance-exported', editionId, tournamentId || editionId),
  );
  return (
    '\uFEFF' +
    columns.map((c) => csvCell(headings[c][language === 'fr' ? 0 : 1])).join(',') +
    '\r\n' +
    data.people
      .map((p) =>
        columns
          .map((c) =>
            csvCell(
              typeof (p as any)[c] === 'boolean'
                ? (p as any)[c]
                  ? language === 'fr'
                    ? 'Oui'
                    : 'Yes'
                  : language === 'fr'
                    ? 'Non'
                    : 'No'
                : (p as any)[c],
            ),
          )
          .join(','),
      )
      .join('\r\n')
  );
}
