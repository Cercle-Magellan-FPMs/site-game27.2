import { and, eq, isNull, desc } from 'drizzle-orm';
import { randomBytes, createHash, randomUUID } from 'node:crypto';
import { symmetricEncrypt, symmetricDecrypt } from 'better-auth/crypto';
import QRCode from 'qrcode';
import { getDb } from '../db';
import * as s from '../db/schema';
import { AccessError, requireRecent, type Principal } from '../auth/context';
import { backendConfig } from '../config';
import { authorize } from '../services/permissions';
import { lockEdition } from '../participation/lock';
import {
  liveUser,
  profileReady,
  editionConfig,
  hasAcceptance,
  tournamentConfig,
} from '../participation/common';
import { regulationHash } from '../participation/model';
import { notify } from '../participation/notifications';
import { balance, configuration, gate, financialAudit, type Executor } from './service';
import { reason } from './model';
const digest = (token: string) => createHash('sha256').update(token).digest('hex');
const tokenKey = () =>
  createHash('sha256')
    .update('game-ticket-v1:' + backendConfig().authSecret)
    .digest('hex');
export async function admissionEligibility(
  tx: Executor,
  editionId: string,
  userId: string,
  forCheckIn = false,
) {
  const [person] = await tx.select().from(s.user).where(eq(s.user.id, userId));
  if (!person || person.disabledAt || person.deletionRequestedAt || !person.emailVerified)
    return { allowed: false, code: 'ACCOUNT_UNAVAILABLE' };
  const [reg] = await tx
    .select()
    .from(s.eventRegistration)
    .where(
      and(eq(s.eventRegistration.editionId, editionId), eq(s.eventRegistration.userId, userId)),
    );
  if (reg?.state !== 'accepted') return { allowed: false, code: 'REGISTRATION_NOT_ACCEPTED' };
  const config = (await configuration(tx, editionId)).data;
  if (
    !gate(forCheckIn ? 'CHECK_IN' : 'TICKETING') ||
    !(forCheckIn ? config.checkInEnabled : config.ticketsEnabled) ||
    !config.accessConditionsConfirmed
  )
    return { allowed: false, code: 'ADMISSION_DISABLED' };
  let ed;
  try {
    ed = (await editionConfig(tx, editionId)).data;
  } catch {
    return { allowed: false, code: 'REGISTRATION_CLOSED' };
  }
  try {
    await profileReady(tx, userId, editionId);
  } catch {
    return { allowed: false, code: 'PROFILE_INCOMPLETE' };
  }
  if (!(await hasAcceptance(tx, userId, editionId, null, ed)))
    return { allowed: false, code: 'REGULATION_ACCEPTANCE_REQUIRED' };
  const players = await tx
    .select({ p: s.entryPlayer, e: s.tournamentEntry })
    .from(s.entryPlayer)
    .innerJoin(s.tournamentEntry, eq(s.entryPlayer.entryId, s.tournamentEntry.id))
    .where(
      and(
        eq(s.entryPlayer.userId, userId),
        eq(s.entryPlayer.editionId, editionId),
        isNull(s.entryPlayer.withdrawnAt),
        eq(s.tournamentEntry.state, 'accepted'),
      ),
    );
  for (const { p, e } of players) {
    const { data } = await tournamentConfig(tx, e.tournamentId, false);
    if (!p.confirmedAt || p.regulationHash !== regulationHash('tournament', data))
      return { allowed: false, code: 'REGULATION_ACCEPTANCE_REQUIRED' };
  }
  const [o] = await tx
    .select()
    .from(s.financialOrder)
    .where(and(eq(s.financialOrder.editionId, editionId), eq(s.financialOrder.userId, userId)));
  if (!o) return { allowed: false, code: 'PRICE_UNKNOWN' };
  const b = await balance(tx, o.id);
  if (b.order.exceptionState !== 'none')
    return { allowed: false, code: 'FINANCIAL_REVIEW_REQUIRED' };
  if (!b.order.pricingComplete) return { allowed: false, code: 'PRICE_UNKNOWN' };
  const late = o.deadline && o.deadline.getTime() < Date.now() && b.balanceCents > 0;
  if (late && config.latePolicy === 'block') return { allowed: false, code: 'PAYMENT_LATE' };
  if (b.balanceCents > 0 && (forCheckIn || config.ticketPolicy !== 'on_site'))
    return { allowed: false, code: 'PAYMENT_DUE' };
  return { allowed: true, code: b.balanceCents > 0 ? 'ON_SITE_PAYMENT_DUE' : 'ADMISSION_ALLOWED' };
}
export async function issueTicket(
  actor: Principal,
  editionId: string,
  userId = actor.user.id,
  replace = false,
  why = 'Participant requested their admission ticket',
) {
  if (userId !== actor.user.id || replace) {
    await authorize(actor, 'ticket.manage', { editionId });
    requireRecent(actor);
    reason.parse(why);
  }
  return getDb().transaction(async (tx) => {
    await lockEdition(tx, editionId);
    await liveUser(tx, actor.user.id);
    const eligible = await admissionEligibility(tx, editionId, userId);
    if (!eligible.allowed) throw new AccessError(eligible.code, 409);
    const [existing] = await tx
      .select()
      .from(s.ticket)
      .where(and(eq(s.ticket.editionId, editionId), eq(s.ticket.userId, userId)));
    if (existing && !replace) {
      if (existing.state !== 'valid') throw new AccessError('TICKET_REVOKED', 409);
      return { id: existing.id };
    }
    const token = randomBytes(32).toString('base64url'),
      cipher = await symmetricEncrypt({ key: tokenKey(), data: token });
    let id: string;
    if (existing) {
      await tx
        .update(s.ticket)
        .set({
          tokenHash: digest(token),
          tokenCiphertext: cipher,
          state: 'valid',
          generation: existing.generation + 1,
          issuedAt: new Date(),
          revokedAt: null,
        })
        .where(eq(s.ticket.id, existing.id));
      id = existing.id;
    } else {
      const [r] = await tx
        .insert(s.ticket)
        .values({
          editionId,
          userId,
          reference: 'T-' + randomUUID().replace(/-/g, '').toUpperCase(),
          tokenHash: digest(token),
          tokenCiphertext: cipher,
        })
        .returning();
      id = r.id;
    }
    await financialAudit(
      tx,
      actor,
      replace ? 'ticket-reissued' : 'ticket-issued',
      editionId,
      id,
      why,
    );
    await notify(
      tx,
      userId,
      replace ? 'ticket-replaced' : 'ticket-available',
      'ticket:' + id + ':' + (existing ? existing.generation + 1 : 1),
      { editionId },
    );
    return { id };
  });
}
export async function myTicket(actor: Principal, editionId: string) {
  const [t] = await getDb()
    .select()
    .from(s.ticket)
    .where(and(eq(s.ticket.editionId, editionId), eq(s.ticket.userId, actor.user.id)));
  if (!t) return null;
  const eligibility = await admissionEligibility(getDb(), editionId, actor.user.id);
  return {
    id: t.id,
    reference: t.reference,
    state: t.state,
    generation: t.generation,
    issuedAt: t.issuedAt,
    eligibility,
    qr:
      t.state === 'valid'
        ? await QRCode.toDataURL(
            await symmetricDecrypt({ key: tokenKey(), data: t.tokenCiphertext }),
            { errorCorrectionLevel: 'M', margin: 4 },
          )
        : null,
  };
}
export async function revokeTicket(actor: Principal, editionId: string, id: string, why: string) {
  await authorize(actor, 'ticket.manage', { editionId });
  requireRecent(actor);
  reason.parse(why);
  return getDb().transaction(async (tx) => {
    await lockEdition(tx, editionId);
    const [t] = await tx
      .select()
      .from(s.ticket)
      .where(and(eq(s.ticket.id, id), eq(s.ticket.editionId, editionId)));
    if (!t) throw new AccessError('NOT_FOUND', 404);
    await tx
      .update(s.ticket)
      .set({ state: 'revoked', revokedAt: new Date() })
      .where(eq(s.ticket.id, id));
    await financialAudit(tx, actor, 'ticket-revoked', editionId, id, why);
    await notify(tx, t.userId, 'ticket-revoked', 'revoke:' + id + ':' + t.generation, {
      editionId,
    });
  });
}
export async function attendance(tx: Executor, editionId: string, userId: string) {
  const rows = await tx
    .select()
    .from(s.checkInEvent)
    .where(and(eq(s.checkInEvent.editionId, editionId), eq(s.checkInEvent.userId, userId)))
    .orderBy(desc(s.checkInEvent.createdAt), desc(s.checkInEvent.id));
  return { arrived: rows[0]?.action === 'arrive', last: rows[0] || null, history: rows };
}
async function locateTicket(tx: Executor, editionId: string, input: string) {
  if (input.length > 150) throw new AccessError('UNKNOWN_TICKET', 404);
  const [t] = await tx
    .select()
    .from(s.ticket)
    .where(
      input.startsWith('T-')
        ? eq(s.ticket.reference, input)
        : eq(s.ticket.tokenHash, digest(input)),
    );
  if (!t) throw new AccessError('UNKNOWN_TICKET', 404);
  if (t.editionId !== editionId) throw new AccessError('WRONG_EDITION', 409);
  return t;
}
export async function inspectTicket(actor: Principal, editionId: string, input: string) {
  await authorize(actor, 'checkin.read', { editionId });
  const tx = getDb(),
    t = await locateTicket(tx, editionId, input);
  const [u] = await tx
    .select({
      id: s.user.id,
      firstName: s.user.firstName,
      lastName: s.user.lastName,
      nickname: s.profile.nickname,
    })
    .from(s.user)
    .leftJoin(s.profile, eq(s.profile.userId, s.user.id))
    .where(eq(s.user.id, t.userId));
  const eligibility =
    t.state !== 'valid'
      ? { allowed: false, code: 'TICKET_REVOKED' }
      : await admissionEligibility(tx, editionId, t.userId, true);
  const a = await attendance(tx, editionId, t.userId);
  return {
    ticketId: t.id,
    reference: t.reference,
    person: u,
    eligibility,
    arrived: a.arrived,
    last: a.last ? { action: a.last.action, createdAt: a.last.createdAt } : null,
  };
}
export async function checkIn(
  actor: Principal,
  editionId: string,
  input: {
    ticket: string;
    action: 'arrive' | 'exit' | 'undo';
    method: 'qr' | 'reference' | 'search' | 'correction';
    reason: string;
    idempotencyKey: string;
  },
) {
  await authorize(actor, 'checkin.manage', { editionId });
  if (input.action !== 'arrive') {
    requireRecent(actor);
    reason.parse(input.reason);
  }
  return getDb().transaction(async (tx) => {
    await lockEdition(tx, editionId);
    const c = (await configuration(tx, editionId)).data;
    if (!gate('CHECK_IN') || !c.checkInEnabled) throw new AccessError('ADMISSION_DISABLED', 409);
    const t = await locateTicket(tx, editionId, input.ticket);
    const [old] = await tx
      .select()
      .from(s.checkInEvent)
      .where(
        and(
          eq(s.checkInEvent.editionId, editionId),
          eq(s.checkInEvent.idempotencyKey, input.idempotencyKey),
        ),
      );
    if (old) {
      if (old.ticketId !== t.id || old.action !== input.action)
        throw new AccessError('IDEMPOTENCY_CONFLICT', 409);
      return old;
    }
    const [ack] = await tx
      .select()
      .from(s.auditEvent)
      .where(
        and(
          eq(s.auditEvent.editionId, editionId),
          eq(s.auditEvent.action, 'finance.checkin-duplicate'),
          eq(s.auditEvent.resourceId, input.idempotencyKey),
        ),
      );
    if (ack) {
      if (ack.targetUserId !== t.userId || input.action !== 'arrive')
        throw new AccessError('IDEMPOTENCY_CONFLICT', 409);
      return { alreadyArrived: true, last: { createdAt: ack.createdAt } };
    }
    const a = await attendance(tx, editionId, t.userId);
    if (input.action === 'arrive') {
      if (t.state !== 'valid') throw new AccessError('TICKET_REVOKED', 409);
      const eligible = await admissionEligibility(tx, editionId, t.userId, true);
      if (!eligible.allowed) throw new AccessError(eligible.code, 409);
      if (a.arrived) {
        await tx.insert(s.auditEvent).values({
          actorId: actor.user.id,
          targetUserId: t.userId,
          editionId,
          action: 'finance.checkin-duplicate',
          resourceId: input.idempotencyKey,
        });
        return { alreadyArrived: true, last: a.last };
      }
      if (
        a.history.some((x) => x.action === 'arrive') &&
        !c.allowReturns &&
        a.last?.action !== 'undo'
      )
        throw new AccessError('RETURNS_DISABLED', 409);
    }
    if (input.action === 'exit' && (!c.allowReturns || !a.arrived))
      throw new AccessError('RETURNS_DISABLED', 409);
    if (input.action === 'undo' && !a.arrived) throw new AccessError('NO_ARRIVAL', 409);
    const [r] = await tx
      .insert(s.checkInEvent)
      .values({
        ...input,
        editionId,
        ticketId: t.id,
        userId: t.userId,
        actorId: actor.user.id,
        reason: input.reason || 'Explicit authorized arrival',
      })
      .returning();
    await financialAudit(tx, actor, 'checkin-' + input.action, editionId, r.id, input.reason);
    return r;
  });
}

/** Private printing adapter: reuse a live ticket; never issue or mutate one. */
export async function ticketTokenForBadge(
  actor: Principal,
  editionId: string,
  userId: string,
  tournamentId?: string,
) {
  await authorize(actor, 'badge.qr', { editionId, tournamentId });
  requireRecent(actor);
  if (!gate('TICKETING') || !(await configuration(getDb(), editionId)).data.ticketsEnabled)
    return undefined;
  if (tournamentId) {
    const [t] = await getDb()
      .select({ id: s.tournament.id })
      .from(s.tournament)
      .where(and(eq(s.tournament.id, tournamentId), eq(s.tournament.editionId, editionId)));
    if (!t) throw new AccessError('INVALID_SCOPE', 400);
  }
  const { userScopeFilter } = await import('../services/user-scope');
  const [ticket] = await getDb()
    .select({ ticket: s.ticket })
    .from(s.ticket)
    .innerJoin(s.user, eq(s.user.id, s.ticket.userId))
    .where(
      and(
        eq(s.ticket.editionId, editionId),
        eq(s.ticket.userId, userId),
        eq(s.ticket.state, 'valid'),
        userScopeFilter(editionId, tournamentId),
      ),
    );
  return ticket
    ? await symmetricDecrypt({ key: tokenKey(), data: ticket.ticket.tokenCiphertext })
    : undefined;
}
