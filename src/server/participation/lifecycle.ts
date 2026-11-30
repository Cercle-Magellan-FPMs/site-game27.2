import { and, eq, inArray, isNull, ne } from 'drizzle-orm';
import { getDb, type DbTransaction as Tx } from '../db';
import * as s from '../db/schema';
import { AccessError, requireRecent, type Principal } from '../auth/context';
import { activeEntryStates } from './model';
import { history, transaction } from './common';
import { captain, findTeam } from './teams';
import { cancelEntryTx, promoteAutomatic, withdrawPlayerTx } from './entries';
import { notifyMembers } from './notifications';
import { lockEdition } from './lock';
export async function dissolveTx(
  tx: Tx,
  t: typeof s.team.$inferSelect,
  actorId: string | null,
  reason: string,
) {
  const entries = await tx
    .select()
    .from(s.tournamentEntry)
    .where(
      and(eq(s.tournamentEntry.teamId, t.id), inArray(s.tournamentEntry.state, activeEntryStates)),
    );
  for (const e of entries) await cancelEntryTx(tx, e, actorId, reason);
  await tx
    .update(s.team)
    .set({ state: 'dissolved', captainUserId: null, updatedAt: new Date() })
    .where(eq(s.team.id, t.id));
  await tx
    .update(s.teamInvitation)
    .set({ state: 'revoked', answeredAt: new Date() })
    .where(and(eq(s.teamInvitation.teamId, t.id), eq(s.teamInvitation.state, 'pending')));
  await history(tx, actorId, 'team.dissolved', { editionId: t.editionId, teamId: t.id }, reason);
  await notifyMembers(tx, t.id, 'team-changed', 'team-dissolved:' + t.id);
  for (const e of entries) await promoteAutomatic(tx, e.tournamentId);
}
export async function dissolveTeam(actor: Principal, id: string, cancelEntries: boolean) {
  requireRecent(actor);
  const t = await findTeam(getDb(), id);
  return transaction(actor, t.editionId, async (tx) => {
    const current = await captain(tx, actor, id);
    const [entry] = await tx
      .select({ id: s.tournamentEntry.id })
      .from(s.tournamentEntry)
      .where(
        and(eq(s.tournamentEntry.teamId, id), inArray(s.tournamentEntry.state, activeEntryStates)),
      )
      .limit(1);
    if (entry && !cancelEntries)
      throw new AccessError('CANCEL_ENTRIES_ACKNOWLEDGEMENT_REQUIRED', 409);
    await dissolveTx(tx, current, actor.user.id, 'captain-request');
  });
}
export async function handleUnavailableUser(
  tx: Tx,
  userId: string,
  actorId: string | null,
  reason: string,
) {
  const memberships = await tx
    .select({ editionId: s.teamMembership.editionId, teamId: s.teamMembership.teamId })
    .from(s.teamMembership)
    .where(and(eq(s.teamMembership.userId, userId), isNull(s.teamMembership.leftAt)));
  const registrations = await tx
    .select()
    .from(s.eventRegistration)
    .where(
      and(
        eq(s.eventRegistration.userId, userId),
        inArray(s.eventRegistration.state, ['pending', 'accepted']),
      ),
    );
  const entries = await tx
    .select({ e: s.tournamentEntry })
    .from(s.entryPlayer)
    .innerJoin(s.tournamentEntry, eq(s.entryPlayer.entryId, s.tournamentEntry.id))
    .where(
      and(
        eq(s.entryPlayer.userId, userId),
        isNull(s.entryPlayer.withdrawnAt),
        inArray(s.tournamentEntry.state, activeEntryStates),
      ),
    );
  const editions = [
    ...new Set([
      ...memberships.map((m) => m.editionId),
      ...registrations.map((r) => r.editionId),
      ...entries.map(({ e }) => e.editionId),
    ]),
  ].sort();
  for (const id of editions) await lockEdition(tx, id);
  for (const { teamId } of memberships) {
    const t = await findTeam(tx, teamId);
    if (t.state !== 'active' || t.captainUserId !== userId) continue;
    const [replacement] = await tx
      .select({ id: s.user.id })
      .from(s.teamMembership)
      .innerJoin(s.user, eq(s.teamMembership.userId, s.user.id))
      .where(
        and(
          eq(s.teamMembership.teamId, teamId),
          isNull(s.teamMembership.leftAt),
          ne(s.user.id, userId),
          isNull(s.user.disabledAt),
          isNull(s.user.deletionRequestedAt),
          eq(s.user.emailVerified, true),
        ),
      )
      .orderBy(s.teamMembership.joinedAt, s.user.id)
      .limit(1);
    if (replacement) {
      await tx
        .update(s.team)
        .set({ captainUserId: replacement.id, updatedAt: new Date() })
        .where(eq(s.team.id, teamId));
      await history(
        tx,
        actorId,
        'team.captain-unavailable',
        { editionId: t.editionId, teamId },
        reason,
      );
      await notifyMembers(
        tx,
        teamId,
        'captain-transferred',
        'unavailable-captain:' + teamId + ':' + crypto.randomUUID(),
      );
    } else await dissolveTx(tx, t, actorId, reason);
  }
  await tx
    .update(s.teamMembership)
    .set({ leftAt: new Date() })
    .where(and(eq(s.teamMembership.userId, userId), isNull(s.teamMembership.leftAt)));
  for (const { e: old } of entries) {
    const [e] = await tx.select().from(s.tournamentEntry).where(eq(s.tournamentEntry.id, old.id));
    if (!activeEntryStates.includes(e.state)) continue;
    await withdrawPlayerTx(tx, e, userId, reason, actorId);
    await promoteAutomatic(tx, e.tournamentId);
  }
  for (const r of registrations) {
    await tx
      .update(s.eventRegistration)
      .set({ state: 'cancelled', updatedAt: new Date(), decidedBy: actorId })
      .where(eq(s.eventRegistration.id, r.id));
    await history(
      tx,
      actorId,
      'event.account-unavailable',
      { editionId: r.editionId, eventRegistrationId: r.id },
      reason,
    );
  }
  await tx
    .update(s.teamInvitation)
    .set({ state: 'revoked', answeredAt: new Date() })
    .where(and(eq(s.teamInvitation.targetUserId, userId), eq(s.teamInvitation.state, 'pending')));
  const { reconcileEdition } = await import('../finance/service');
  for (const editionId of editions) await reconcileEdition(tx, editionId);
}
