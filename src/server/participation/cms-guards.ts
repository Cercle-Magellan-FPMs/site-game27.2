import { and, eq, inArray, isNull, sql } from 'drizzle-orm';
import type { DbTransaction as Tx } from '../db';
import * as s from '../db/schema';
import { AccessError } from '../auth/context';
import { lockEdition } from './lock';
import { countAccepted } from './common';
import { notify } from './notifications';
export async function guardCmsMutation(
  tx: Tx,
  row: Pick<typeof s.cmsResource.$inferSelect, 'id' | 'editionId' | 'kind'>,
  data: Record<string, any>,
) {
  await lockEdition(tx, row.editionId);
  if (row.kind === 'edition') {
    const [order] = await tx
      .select()
      .from(s.financialOrder)
      .where(
        and(
          eq(s.financialOrder.editionId, row.editionId),
          sql`${s.financialOrder.currency}<>${data.currency}`,
        ),
      )
      .limit(1);
    if (order) throw new AccessError('CURRENCY_FROZEN', 409);
    return;
  }
  if (row.kind !== 'tournament') return;
  const count = await countAccepted(tx, row.id);
  if (data.maxEntries !== null && data.maxEntries !== undefined && data.maxEntries < count)
    throw new AccessError('QUOTA_BELOW_ACCEPTED', 409);
  const entries = await tx
    .select()
    .from(s.tournamentEntry)
    .where(
      and(eq(s.tournamentEntry.tournamentId, row.id), eq(s.tournamentEntry.state, 'accepted')),
    );
  for (const entry of entries) {
    const players = await tx
      .select()
      .from(s.entryPlayer)
      .where(and(eq(s.entryPlayer.entryId, entry.id), isNull(s.entryPlayer.withdrawnAt)));
    const starters = players.filter((p) => p.position === 'starter').length,
      subs = players.length - starters;
    if (
      entry.mode !== data.mode ||
      starters < data.minPlayers ||
      starters > data.maxPlayers ||
      subs > data.substitutes
    )
      throw new AccessError('EXISTING_ROSTERS_CONFLICT', 409);
  }
  if (Array.isArray(data.incompatibleTournamentIds))
    for (const id of data.incompatibleTournamentIds) {
      if (id === row.id) throw new AccessError('INVALID_SCOPE', 400);
      const [t] = await tx
        .select()
        .from(s.tournament)
        .where(and(eq(s.tournament.id, id), eq(s.tournament.editionId, row.editionId)));
      if (!t) throw new AccessError('INVALID_SCOPE', 400);
      const conflict = await tx.execute(
        sql`select 1 from entry_player a join entry_player b on a.user_id=b.user_id where a.tournament_id=${row.id} and b.tournament_id=${id} and a.active and b.active limit 1`,
      );
      if (conflict.rows.length) throw new AccessError('EXISTING_COMPATIBILITY_CONFLICT', 409);
    }
}
export async function notifyCmsChange(
  tx: Tx,
  row: typeof s.cmsResource.$inferSelect,
  action: string,
) {
  if (!['edition', 'tournament'].includes(row.kind)) return;
  if (action === 'publish' && JSON.stringify(row.draft) === JSON.stringify(row.published)) return;
  const affected =
    row.kind === 'tournament'
      ? await tx
          .select({
            userId: s.entryPlayer.userId,
            entryId: s.tournamentEntry.id,
            tournamentId: s.tournamentEntry.tournamentId,
          })
          .from(s.entryPlayer)
          .innerJoin(s.tournamentEntry, eq(s.entryPlayer.entryId, s.tournamentEntry.id))
          .where(
            and(
              eq(s.tournamentEntry.tournamentId, row.id),
              inArray(s.tournamentEntry.state, ['draft', 'pending', 'accepted', 'waitlisted']),
              isNull(s.entryPlayer.withdrawnAt),
            ),
          )
      : (
          await tx
            .select({ userId: s.eventRegistration.userId })
            .from(s.eventRegistration)
            .where(
              and(
                eq(s.eventRegistration.editionId, row.id),
                inArray(s.eventRegistration.state, ['pending', 'accepted']),
              ),
            )
        ).map((u) => ({ ...u, entryId: undefined, tournamentId: undefined }));
  for (const u of affected)
    await notify(
      tx,
      u.userId,
      'tournament-changed',
      `cms:${row.id}:${row.revision}:${action}:${u.userId}`,
      { editionId: row.editionId, tournamentId: u.tournamentId, entryId: u.entryId },
    );
}
export async function participationImpact(
  tx: Tx | import('./common').Executor,
  id: string,
  kind: string,
) {
  if (!['edition', 'tournament'].includes(kind)) return { registrations: 0 };
  const [{ count }] =
    kind === 'edition'
      ? await tx
          .select({ count: sql<number>`count(*)::int` })
          .from(s.eventRegistration)
          .where(eq(s.eventRegistration.editionId, id))
      : await tx
          .select({ count: sql<number>`count(*)::int` })
          .from(s.tournamentEntry)
          .where(eq(s.tournamentEntry.tournamentId, id));
  return { registrations: count };
}
