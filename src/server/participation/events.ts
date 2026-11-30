import { and, eq, isNull, inArray } from 'drizzle-orm';
import { getDb } from '../db';
import * as s from '../db/schema';
import { AccessError, requireRecent, type Principal } from '../auth/context';
import { authorize } from '../services/permissions';
import {
  acceptRegulation,
  editionConfig,
  hasAcceptance,
  history,
  profileReady,
  requireActivation,
  requireWindow,
  transaction,
} from './common';
import { withdrawPlayerTx, promoteAutomatic } from './entries';
import { activeEntryStates } from './model';
import { notify } from './notifications';
import { decisionReason } from './model';
export async function registerEvent(actor: Principal, editionId: string, accept: boolean) {
  return transaction(actor, editionId, async (tx) => {
    const { data } = await editionConfig(tx, editionId);
    requireActivation(data);
    await profileReady(tx, actor.user.id, editionId);
    await acceptRegulation(tx, actor, editionId, null, data, accept);
    const [old] = await tx
      .select()
      .from(s.eventRegistration)
      .where(
        and(
          eq(s.eventRegistration.editionId, editionId),
          eq(s.eventRegistration.userId, actor.user.id),
        ),
      );
    if (!old || !['accepted', 'pending'].includes(old.state)) requireWindow(data);
    const state =
      old?.state === 'accepted'
        ? 'accepted'
        : data.registrationValidation === 'automatic'
          ? 'accepted'
          : 'pending';
    const [row] = await tx
      .insert(s.eventRegistration)
      .values({ editionId, userId: actor.user.id, state })
      .onConflictDoUpdate({
        target: [s.eventRegistration.editionId, s.eventRegistration.userId],
        set: { state, updatedAt: new Date() },
      })
      .returning();
    await history(
      tx,
      actor.user.id,
      old?.state === state ? 'event.rules-accepted' : 'event.' + state,
      { editionId, eventRegistrationId: row.id },
    );
    await notify(
      tx,
      actor.user.id,
      state === 'accepted' ? 'registration-accepted' : 'registration-submitted',
      `event:${row.id}:${state}:${row.updatedAt.toISOString()}`,
      { editionId },
    );
    return row;
  });
}
export async function decideEvent(
  actor: Principal,
  id: string,
  action: 'accept' | 'reject' | 'cancel',
  reason: string,
) {
  requireRecent(actor);
  decisionReason.parse(reason);
  const [target] = await getDb()
    .select()
    .from(s.eventRegistration)
    .where(eq(s.eventRegistration.id, id));
  if (!target) throw new AccessError('NOT_FOUND', 404);
  await authorize(actor, 'registration.manage', { editionId: target.editionId });
  return transaction(actor, target.editionId, async (tx) => {
    const [row] = await tx.select().from(s.eventRegistration).where(eq(s.eventRegistration.id, id));
    if (action === 'accept') {
      const { data } = await editionConfig(tx, row.editionId);
      requireActivation(data);
      await profileReady(tx, row.userId, row.editionId);
      if (!(await hasAcceptance(tx, row.userId, row.editionId, null, data)))
        throw new AccessError('REGULATION_ACCEPTANCE_REQUIRED', 409);
    }
    const state = action === 'accept' ? 'accepted' : action === 'reject' ? 'rejected' : 'cancelled';
    await tx
      .update(s.eventRegistration)
      .set({ state, updatedAt: new Date(), decidedBy: actor.user.id })
      .where(eq(s.eventRegistration.id, id));
    if (action !== 'accept') {
      const affected = await tx
        .select({ e: s.tournamentEntry })
        .from(s.entryPlayer)
        .innerJoin(s.tournamentEntry, eq(s.entryPlayer.entryId, s.tournamentEntry.id))
        .where(
          and(
            eq(s.entryPlayer.userId, row.userId),
            eq(s.tournamentEntry.editionId, row.editionId),
            isNull(s.entryPlayer.withdrawnAt),
            inArray(s.tournamentEntry.state, activeEntryStates),
          ),
        );
      for (const { e } of affected) {
        await withdrawPlayerTx(tx, e, row.userId, 'event-' + state, actor.user.id);
        await promoteAutomatic(tx, e.tournamentId);
      }
    }
    await history(
      tx,
      actor.user.id,
      'event.' + state,
      { editionId: row.editionId, eventRegistrationId: id },
      reason,
    );
    await notify(
      tx,
      row.userId,
      action === 'accept'
        ? 'registration-accepted'
        : action === 'reject'
          ? 'registration-rejected'
          : 'registration-cancelled',
      `event:${id}:${state}:${crypto.randomUUID()}`,
      { editionId: row.editionId },
    );
    // Entries retain their history; their eligibility is rechecked before any new acceptance.
  });
}

export async function cancelEvent(actor: Principal, id: string) {
  const [old] = await getDb()
    .select()
    .from(s.eventRegistration)
    .where(eq(s.eventRegistration.id, id));
  if (!old || old.userId !== actor.user.id) throw new AccessError('NOT_FOUND', 404);
  return transaction(actor, old.editionId, async (tx) => {
    const [r] = await tx.select().from(s.eventRegistration).where(eq(s.eventRegistration.id, id));
    await tx
      .update(s.eventRegistration)
      .set({ state: 'cancelled', updatedAt: new Date() })
      .where(eq(s.eventRegistration.id, id));
    const rows = await tx
      .select({ e: s.tournamentEntry })
      .from(s.entryPlayer)
      .innerJoin(s.tournamentEntry, eq(s.entryPlayer.entryId, s.tournamentEntry.id))
      .where(
        and(
          eq(s.entryPlayer.userId, actor.user.id),
          eq(s.tournamentEntry.editionId, r.editionId),
          isNull(s.entryPlayer.withdrawnAt),
          inArray(s.tournamentEntry.state, activeEntryStates),
        ),
      );
    for (const { e } of rows) {
      await withdrawPlayerTx(tx, e, actor.user.id, 'event-cancelled');
      await promoteAutomatic(tx, e.tournamentId);
    }
    await history(
      tx,
      actor.user.id,
      'event.cancelled',
      { editionId: r.editionId, eventRegistrationId: id },
      'participant-request',
    );
    await notify(
      tx,
      actor.user.id,
      'registration-cancelled',
      'event-cancel:' + id + ':' + crypto.randomUUID(),
      { editionId: r.editionId },
    );
  });
}
