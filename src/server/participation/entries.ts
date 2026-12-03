import { and, eq, isNull, inArray, ne, desc } from 'drizzle-orm';
import { z } from 'zod';
import { getDb, type DbTransaction as Tx } from '../db';
import * as s from '../db/schema';
import { AccessError, requireRecent, type Principal } from '../auth/context';
import { authorize } from '../services/permissions';
import { formSchema } from '../cms/model';
import {
  activeEntryStates,
  submittedEntryStates,
  regulationHash,
  validateAnswers,
  decisionReason,
} from './model';
import {
  acceptRegulation,
  countAccepted,
  editionConfig,
  hasAcceptance,
  history,
  liveUser,
  profileReady,
  requireActivation,
  requireWindow,
  tournamentConfig,
  transaction,
  type Executor,
} from './common';
import { captain, findTeam, member } from './teams';
import { notify } from './notifications';
export async function findEntry(tx: Executor, id: string) {
  const [e] = await tx.select().from(s.tournamentEntry).where(eq(s.tournamentEntry.id, id));
  if (!e) throw new AccessError('NOT_FOUND', 404);
  return e;
}
export async function ownEntry(
  tx: Executor,
  actor: Principal,
  e: typeof s.tournamentEntry.$inferSelect,
) {
  if (e.teamId) await captain(tx, actor, e.teamId);
  else if (e.individualUserId !== actor.user.id) throw new AccessError('ENTRY_OWNER_REQUIRED');
}
export function rosterLocked(data: { rosterDeadline: string | null }) {
  return !!data.rosterDeadline && Date.parse(data.rosterDeadline) <= Date.now();
}
async function entryConfig(tx: Executor, e: typeof s.tournamentEntry.$inferSelect) {
  const tournament = await tournamentConfig(tx, e.tournamentId),
    edition = await editionConfig(tx, e.editionId);
  requireActivation(edition.data);
  requireActivation(tournament.data);
  return { tournament, edition };
}
export async function eventEligible(
  tx: Executor,
  userId: string,
  editionId: string,
  requirement: 'accepted' | 'submitted',
) {
  await profileReady(tx, userId, editionId);
  const { data } = await editionConfig(tx, editionId);
  const [r] = await tx
    .select()
    .from(s.eventRegistration)
    .where(
      and(eq(s.eventRegistration.editionId, editionId), eq(s.eventRegistration.userId, userId)),
    );
  if (
    !r ||
    !(requirement === 'accepted' ? ['accepted'] : ['pending', 'accepted']).includes(r.state)
  )
    throw new AccessError('EVENT_REGISTRATION_REQUIRED', 409);
  if (!(await hasAcceptance(tx, userId, editionId, null, data)))
    throw new AccessError('EVENT_RULES_CHANGED', 409);
}
export async function checkCompatibility(
  tx: Executor,
  userId: string,
  entryId: string,
  tournamentId: string,
) {
  const own = (await tournamentConfig(tx, tournamentId, false)).data;
  const claims = await tx
    .select({ entryId: s.entryPlayer.entryId, tournamentId: s.entryPlayer.tournamentId })
    .from(s.entryPlayer)
    .innerJoin(s.tournamentEntry, eq(s.tournamentEntry.id, s.entryPlayer.entryId))
    .where(
      and(
        eq(s.entryPlayer.userId, userId),
        eq(s.entryPlayer.active, true),
        ne(s.entryPlayer.entryId, entryId),
        inArray(s.tournamentEntry.state, activeEntryStates),
      ),
    );
  for (const c of claims) {
    if (c.tournamentId === tournamentId) throw new AccessError('ALREADY_ENTERED', 409);
    const other = (await tournamentConfig(tx, c.tournamentId, false)).data;
    if (
      own.incompatibleTournamentIds.includes(c.tournamentId) ||
      other.incompatibleTournamentIds.includes(tournamentId)
    )
      throw new AccessError('INCOMPATIBLE_TOURNAMENT', 409);
  }
}
async function formForEntry(tx: Executor, e: typeof s.tournamentEntry.$inferSelect) {
  if (!e.formVersionId) return null;
  const [v] = await tx
    .select()
    .from(s.formVersion)
    .where(
      and(
        eq(s.formVersion.id, e.formVersionId),
        eq(s.formVersion.tournamentId, e.tournamentId),
        eq(s.formVersion.state, 'published'),
      ),
    );
  if (!v) throw new AccessError('INVALID_FORM_VERSION', 409);
  return v;
}
async function saveResponse(
  tx: Tx,
  actor: Principal,
  e: typeof s.tournamentEntry.$inferSelect,
  scope: 'individual' | 'collective',
  answers: unknown,
) {
  const version = await formForEntry(tx, e);
  if (!version) {
    if (Object.keys(z.record(z.string(), z.unknown()).parse(answers)).length)
      throw new AccessError('INVALID_FORM_ANSWERS', 400);
    return;
  }
  const validated = validateAnswers(version.definition, scope, answers);
  const where = and(
    eq(s.formResponse.entryId, e.id),
    eq(s.formResponse.formVersionId, version.id),
    eq(s.formResponse.scope, scope),
    scope === 'individual'
      ? eq(s.formResponse.userId, actor.user.id)
      : isNull(s.formResponse.userId),
  );
  const [last] = await tx
    .select()
    .from(s.formResponse)
    .where(where)
    .orderBy(desc(s.formResponse.revision))
    .limit(1);
  await tx.insert(s.formResponse).values({
    editionId: e.editionId,
    tournamentId: e.tournamentId,
    entryId: e.id,
    formVersionId: version.id,
    userId: scope === 'individual' ? actor.user.id : null,
    scope,
    revision: (last?.revision || 0) + 1,
    answers: validated,
    createdBy: actor.user.id,
  });
}
async function latestResponse(
  tx: Executor,
  e: typeof s.tournamentEntry.$inferSelect,
  scope: 'individual' | 'collective',
  userId?: string,
) {
  if (!e.formVersionId) return {};
  const [r] = await tx
    .select()
    .from(s.formResponse)
    .where(
      and(
        eq(s.formResponse.entryId, e.id),
        eq(s.formResponse.formVersionId, e.formVersionId),
        eq(s.formResponse.scope, scope),
        userId ? eq(s.formResponse.userId, userId) : isNull(s.formResponse.userId),
      ),
    )
    .orderBy(desc(s.formResponse.revision))
    .limit(1);
  return r?.answers || {};
}
export async function createEntry(actor: Principal, tournamentId: string, teamId?: string) {
  const { row } = await tournamentConfig(getDb(), tournamentId);
  return transaction(actor, row.editionId, async (tx) => {
    const { data } = await tournamentConfig(tx, tournamentId),
      { data: ed } = await editionConfig(tx, row.editionId);
    requireActivation(ed);
    requireActivation(data);
    requireWindow(data);
    if (data.mode === 'individual')
      await eventEligible(tx, actor.user.id, row.editionId, data.eventRegistrationRequirement);
    if ((data.mode === 'individual' && teamId) || (data.mode !== 'individual' && !teamId))
      throw new AccessError('INVALID_ROSTER', 400);
    let team;
    if (teamId) {
      team = await captain(tx, actor, teamId);
      if (team.editionId !== row.editionId) throw new AccessError('INVALID_SCOPE', 400);
    }
    const [version] = await tx
      .select()
      .from(s.formVersion)
      .where(
        and(eq(s.formVersion.tournamentId, tournamentId), eq(s.formVersion.state, 'published')),
      )
      .orderBy(desc(s.formVersion.version))
      .limit(1);
    const [e] = await tx
      .insert(s.tournamentEntry)
      .values({
        editionId: row.editionId,
        tournamentId,
        teamId,
        individualUserId: teamId ? null : actor.user.id,
        createdBy: actor.user.id,
        mode: data.mode,
        formVersionId: version?.id,
        snapshot: { name: data.name, teamName: team?.name, roster: [] },
      })
      .returning();
    if (!teamId)
      await tx.insert(s.entryPlayer).values({
        editionId: e.editionId,
        tournamentId,
        entryId: e.id,
        userId: actor.user.id,
        position: 'starter',
      });
    await history(tx, actor.user.id, 'entry.created', {
      editionId: e.editionId,
      tournamentId,
      entryId: e.id,
      teamId,
    });
    return e;
  });
}
export async function setRoster(
  actor: Principal,
  id: string,
  input: unknown,
  options: { reason?: string; administrative?: boolean; acknowledgePlaceRelease?: boolean } = {},
) {
  const list = z
    .array(
      z
        .object({ userId: z.string().min(1).max(100), position: z.enum(['starter', 'substitute']) })
        .strict(),
    )
    .min(1)
    .max(200)
    .refine((v) => new Set(v.map((x) => x.userId)).size === v.length)
    .parse(input);
  const old = await findEntry(getDb(), id);
  if (options.administrative) {
    requireRecent(actor);
    decisionReason.parse(options.reason);
    await authorize(actor, 'entry.manage', {
      editionId: old.editionId,
      tournamentId: old.tournamentId,
    });
  }
  return transaction(actor, old.editionId, async (tx) => {
    const e = await findEntry(tx, id);
    if (!e.teamId || !activeEntryStates.includes(e.state))
      throw new AccessError('INVALID_ENTRY_STATE', 409);
    if (!options.administrative) await ownEntry(tx, actor, e);
    const {
      tournament: { data },
    } = await entryConfig(tx, e);
    if (rosterLocked(data) && !options.administrative) throw new AccessError('ROSTER_LOCKED', 409);
    if (e.state === 'accepted' && !options.acknowledgePlaceRelease)
      throw new AccessError('PLACE_RELEASE_ACKNOWLEDGEMENT_REQUIRED', 409);
    if (
      list.filter((p) => p.position === 'starter').length > data.maxPlayers ||
      list.filter((p) => p.position === 'substitute').length > data.substitutes
    )
      throw new AccessError('INVALID_ROSTER', 400);
    for (const p of list) {
      await member(tx, p.userId, e.teamId);
      await liveUser(tx, p.userId);
    }
    const previous = await tx.select().from(s.entryPlayer).where(eq(s.entryPlayer.entryId, id));
    for (const p of previous)
      if (!list.some((x) => x.userId === p.userId))
        await tx
          .update(s.entryPlayer)
          .set({ active: false, withdrawnAt: new Date() })
          .where(eq(s.entryPlayer.id, p.id));
    for (const p of list) {
      const last = previous.find((x) => x.userId === p.userId),
        same = last && !last.withdrawnAt && last.position === p.position;
      await tx
        .insert(s.entryPlayer)
        .values({
          editionId: e.editionId,
          tournamentId: e.tournamentId,
          entryId: id,
          teamId: e.teamId,
          userId: p.userId,
          position: p.position,
        })
        .onConflictDoUpdate({
          target: [s.entryPlayer.entryId, s.entryPlayer.userId],
          set: {
            position: p.position,
            withdrawnAt: null,
            ...(!same
              ? {
                  active: false,
                  confirmedAt: null,
                  eligibilityConfirmed: false,
                  regulationHash: null,
                }
              : {}),
          },
        });
      if (!same)
        await notify(
          tx,
          p.userId,
          'participation-requested',
          `entry-roster:${id}:${e.revision + 1}:${p.userId}`,
          { editionId: e.editionId, tournamentId: e.tournamentId, entryId: id, teamId: e.teamId },
        );
    }
    await tx
      .update(s.tournamentEntry)
      .set({ state: 'draft', revision: e.revision + 1, updatedAt: new Date() })
      .where(eq(s.tournamentEntry.id, id));
    await history(
      tx,
      actor.user.id,
      options.administrative ? 'entry.roster-exception' : 'entry.roster-updated',
      { editionId: e.editionId, tournamentId: e.tournamentId, entryId: id, teamId: e.teamId },
      options.reason,
    );
    if (e.state === 'accepted') await promoteAutomatic(tx, e.tournamentId);
  });
}
export async function confirmPlayer(
  actor: Principal,
  id: string,
  answers: unknown,
  accept: boolean,
  eligibility: boolean,
) {
  const old = await findEntry(getDb(), id);
  return transaction(actor, old.editionId, async (tx) => {
    const e = await findEntry(tx, id);
    if (!activeEntryStates.includes(e.state)) throw new AccessError('INVALID_ENTRY_STATE', 409);
    const [p] = await tx
      .select()
      .from(s.entryPlayer)
      .where(
        and(
          eq(s.entryPlayer.entryId, id),
          eq(s.entryPlayer.userId, actor.user.id),
          isNull(s.entryPlayer.withdrawnAt),
        ),
      );
    if (!p) throw new AccessError('NOT_FOUND', 404);
    const {
      tournament: { data },
    } = await entryConfig(tx, e);
    if (p.confirmedAt && rosterLocked(data)) {
      if (p.regulationHash === regulationHash('tournament', data))
        throw new AccessError('ROSTER_LOCKED', 409);
      const version = await formForEntry(tx, e);
      const previous = await latestResponse(tx, e, 'individual', actor.user.id);
      const next = version
        ? validateAnswers(version.definition, 'individual', answers)
        : z.record(z.string(), z.unknown()).parse(answers);
      if (JSON.stringify(previous) !== JSON.stringify(next))
        throw new AccessError('ROSTER_LOCKED', 409);
    }
    if (e.teamId) await member(tx, actor.user.id, e.teamId);
    await eventEligible(tx, actor.user.id, e.editionId, data.eventRegistrationRequirement);
    if (!eligibility) throw new AccessError('ELIGIBILITY_CONFIRMATION_REQUIRED', 400);
    await checkCompatibility(tx, actor.user.id, id, e.tournamentId);
    await saveResponse(tx, actor, e, 'individual', answers);
    const hash = await acceptRegulation(tx, actor, e.editionId, e.tournamentId, data, accept);
    await tx
      .update(s.entryPlayer)
      .set({
        confirmedAt: new Date(),
        initialConfirmationAt: p.initialConfirmationAt || new Date(),
        active: true,
        eligibilityConfirmed: true,
        regulationHash: hash,
      })
      .where(eq(s.entryPlayer.id, p.id));
    await history(tx, actor.user.id, 'entry.player-confirmed', {
      editionId: e.editionId,
      tournamentId: e.tournamentId,
      entryId: id,
    });
  });
}
export async function collectiveResponse(actor: Principal, id: string, answers: unknown) {
  const old = await findEntry(getDb(), id);
  return transaction(actor, old.editionId, async (tx) => {
    const e = await findEntry(tx, id);
    await ownEntry(tx, actor, e);
    const {
      tournament: { data },
    } = await entryConfig(tx, e);
    if (!activeEntryStates.includes(e.state) || rosterLocked(data))
      throw new AccessError('ROSTER_LOCKED', 409);
    await saveResponse(tx, actor, e, 'collective', answers);
    await history(tx, actor.user.id, 'entry.collective-response', {
      editionId: e.editionId,
      tournamentId: e.tournamentId,
      entryId: id,
    });
  });
}
export async function entryEligible(tx: Executor, e: typeof s.tournamentEntry.$inferSelect) {
  const {
    tournament: { data },
  } = await entryConfig(tx, e);
  if (e.mode !== data.mode) throw new AccessError('INVALID_ROSTER', 409);
  const players = await tx
    .select()
    .from(s.entryPlayer)
    .where(and(eq(s.entryPlayer.entryId, e.id), isNull(s.entryPlayer.withdrawnAt)));
  const starters = players.filter((p) => p.position === 'starter').length,
    subs = players.length - starters;
  if (starters < data.minPlayers || starters > data.maxPlayers || subs > data.substitutes)
    throw new AccessError('INVALID_ROSTER', 409);
  const version = await formForEntry(tx, e);
  for (const p of players) {
    await eventEligible(tx, p.userId, e.editionId, data.eventRegistrationRequirement);
    if (e.teamId) await member(tx, p.userId, e.teamId);
    if (
      !p.confirmedAt ||
      !p.active ||
      !p.eligibilityConfirmed ||
      p.regulationHash !== regulationHash('tournament', data) ||
      !(await hasAcceptance(tx, p.userId, e.editionId, e.tournamentId, data))
    )
      throw new AccessError('PLAYER_CONFIRMATION_REQUIRED', 409);
    await checkCompatibility(tx, p.userId, e.id, e.tournamentId);
    if (version)
      validateAnswers(
        version.definition,
        'individual',
        await latestResponse(tx, e, 'individual', p.userId),
      );
  }
  if (version)
    validateAnswers(version.definition, 'collective', await latestResponse(tx, e, 'collective'));
  return { data, players };
}
async function notifyEntry(
  tx: Tx,
  e: typeof s.tournamentEntry.$inferSelect,
  kind: Parameters<typeof notify>[2],
  key: string,
) {
  const ids = new Set(
    (
      await tx
        .select({ id: s.entryPlayer.userId })
        .from(s.entryPlayer)
        .where(and(eq(s.entryPlayer.entryId, e.id), isNull(s.entryPlayer.withdrawnAt)))
    ).map((p) => p.id),
  );
  if (e.teamId) ids.add((await findTeam(tx, e.teamId)).captainUserId!);
  for (const id of ids)
    await notify(tx, id, kind, key, {
      editionId: e.editionId,
      tournamentId: e.tournamentId,
      entryId: e.id,
      teamId: e.teamId,
    });
}
export async function submitEntry(actor: Principal, id: string) {
  const old = await findEntry(getDb(), id);
  return transaction(actor, old.editionId, async (tx) => {
    const e = await findEntry(tx, id);
    await ownEntry(tx, actor, e);
    if (!activeEntryStates.includes(e.state)) throw new AccessError('INVALID_ENTRY_STATE', 409);
    const { data, players } = await entryEligible(tx, e);
    if (!e.submittedAt) requireWindow(data);
    if (e.state === 'accepted') return e;
    if (e.state === 'waitlisted') {
      await promoteAutomatic(tx, e.tournamentId);
      return findEntry(tx, id);
    }
    if (
      e.state === 'pending' &&
      data.validation === 'manual' &&
      (data.maxEntries === null || (await countAccepted(tx, e.tournamentId)) < data.maxEntries)
    )
      return e;

    const full =
      data.maxEntries !== null && (await countAccepted(tx, e.tournamentId)) >= data.maxEntries;
    if (full && !data.waitingList) throw new AccessError('TOURNAMENT_FULL', 409);
    const state = full ? 'waitlisted' : data.validation === 'automatic' ? 'accepted' : 'pending';
    const now = new Date();
    const snapshot = {
      ...e.snapshot,
      name: data.name,
      roster: players.map((p) => ({
        userId: p.userId,
        position: p.position,
        confirmedAt: p.confirmedAt?.toISOString(),
      })),
      formVersionId: e.formVersionId,
      regulationHash: regulationHash('tournament', data),
    };
    const [updated] = await tx
      .update(s.tournamentEntry)
      .set({
        state,
        snapshot,
        submittedAt: e.submittedAt || now,
        waitlistedAt: state === 'waitlisted' ? e.waitlistedAt || now : null,
        updatedAt: now,
        revision: e.revision + 1,
      })
      .where(eq(s.tournamentEntry.id, id))
      .returning();
    await history(tx, actor.user.id, 'entry.' + state, {
      editionId: e.editionId,
      tournamentId: e.tournamentId,
      entryId: id,
    });
    await notifyEntry(
      tx,
      e,
      state === 'accepted'
        ? 'registration-accepted'
        : state === 'waitlisted'
          ? 'registration-waitlisted'
          : 'registration-submitted',
      `entry-submit:${id}:${updated.revision}`,
    );
    return updated;
  });
}
export async function cancelEntryTx(
  tx: Tx,
  e: typeof s.tournamentEntry.$inferSelect,
  actorId: string | null,
  reason: string,
  state: 'cancelled' | 'rejected' | 'disqualified' = 'cancelled',
) {
  if (!activeEntryStates.includes(e.state)) throw new AccessError('INVALID_ENTRY_STATE', 409);
  await tx
    .update(s.tournamentEntry)
    .set({ state, revision: e.revision + 1, updatedAt: new Date(), decidedBy: actorId })
    .where(eq(s.tournamentEntry.id, e.id));
  await tx.update(s.entryPlayer).set({ active: false }).where(eq(s.entryPlayer.entryId, e.id));
  await history(
    tx,
    actorId,
    'entry.' + state,
    { editionId: e.editionId, tournamentId: e.tournamentId, entryId: e.id, teamId: e.teamId },
    reason,
  );
  await notifyEntry(
    tx,
    e,
    state === 'cancelled'
      ? 'registration-cancelled'
      : state === 'disqualified'
        ? 'registration-disqualified'
        : 'registration-rejected',
    `entry-end:${e.id}:${e.revision + 1}`,
  );
}
export async function cancelEntry(actor: Principal, id: string) {
  const old = await findEntry(getDb(), id);
  return transaction(actor, old.editionId, async (tx) => {
    const e = await findEntry(tx, id);
    await ownEntry(tx, actor, e);
    await cancelEntryTx(tx, e, actor.user.id, 'participant-request');
    await promoteAutomatic(tx, e.tournamentId);
  });
}
export async function withdrawPlayerTx(
  tx: Tx,
  e: typeof s.tournamentEntry.$inferSelect,
  userId: string,
  reason: string,
  sourceActorId: string | null = userId,
) {
  if (e.individualUserId === userId) {
    await cancelEntryTx(tx, e, sourceActorId, reason);
    return;
  }
  const [p] = await tx
    .update(s.entryPlayer)
    .set({ active: false, confirmedAt: null, withdrawnAt: new Date() })
    .where(
      and(
        eq(s.entryPlayer.entryId, e.id),
        eq(s.entryPlayer.userId, userId),
        isNull(s.entryPlayer.withdrawnAt),
      ),
    )
    .returning();
  if (!p) return;
  await tx
    .update(s.tournamentEntry)
    .set({
      state: e.state === 'accepted' ? 'pending' : e.state,
      revision: e.revision + 1,
      updatedAt: new Date(),
    })
    .where(eq(s.tournamentEntry.id, e.id));
  await history(
    tx,
    sourceActorId,
    'entry.player-withdrawn',
    { editionId: e.editionId, tournamentId: e.tournamentId, entryId: e.id },
    reason,
  );
  await notifyEntry(
    tx,
    e,
    'actions-required',
    `entry-withdraw:${e.id}:${userId}:${e.revision + 1}`,
  );
}
export async function withdrawPlayer(actor: Principal, id: string) {
  const old = await findEntry(getDb(), id);
  return transaction(actor, old.editionId, async (tx) => {
    const e = await findEntry(tx, id);
    if (!activeEntryStates.includes(e.state)) throw new AccessError('INVALID_ENTRY_STATE', 409);
    const [p] = await tx
      .select()
      .from(s.entryPlayer)
      .where(
        and(
          eq(s.entryPlayer.entryId, id),
          eq(s.entryPlayer.userId, actor.user.id),
          isNull(s.entryPlayer.withdrawnAt),
        ),
      );
    if (!p) throw new AccessError('NOT_FOUND', 404);
    await withdrawPlayerTx(tx, e, actor.user.id, 'participant-request');
    await promoteAutomatic(tx, e.tournamentId);
  });
}
export async function promoteAutomatic(tx: Tx, tournamentId: string) {
  const { row, data } = await tournamentConfig(tx, tournamentId, false);
  if (!['published'].includes(row.state) || row.deletedAt || !data.confirmed || !data.visible)
    return;
  try {
    const { data: ed } = await editionConfig(tx, row.editionId);
    requireActivation(ed);
    requireActivation(data);
  } catch {
    return;
  }
  const waiting = await tx
    .select()
    .from(s.tournamentEntry)
    .where(
      and(
        eq(s.tournamentEntry.tournamentId, tournamentId),
        eq(s.tournamentEntry.state, 'waitlisted'),
      ),
    )
    .orderBy(s.tournamentEntry.waitlistedAt, s.tournamentEntry.id);
  for (const e of waiting) {
    if (data.maxEntries !== null && (await countAccepted(tx, tournamentId)) >= data.maxEntries)
      break;
    try {
      await entryEligible(tx, e);
    } catch {
      continue;
    }
    if (data.validation === 'manual') {
      await notifyEntry(tx, e, 'registration-promoted', `manual-place:${e.id}:${e.revision}`);
      break;
    }
    await tx
      .update(s.tournamentEntry)
      .set({ state: 'accepted', updatedAt: new Date(), revision: e.revision + 1 })
      .where(eq(s.tournamentEntry.id, e.id));
    await history(tx, null, 'entry.promoted', {
      editionId: e.editionId,
      tournamentId,
      entryId: e.id,
    });
    await notifyEntry(tx, e, 'registration-promoted', `auto-promote:${e.id}:${e.revision + 1}`);
  }
}
export async function decideEntry(
  actor: Principal,
  id: string,
  action: 'accept' | 'reject' | 'cancel' | 'disqualify' | 'promote',
  reason: string,
) {
  requireRecent(actor);
  decisionReason.parse(reason);
  const old = await findEntry(getDb(), id);
  await authorize(actor, 'entry.manage', {
    editionId: old.editionId,
    tournamentId: old.tournamentId,
  });
  return transaction(actor, old.editionId, async (tx) => {
    const e = await findEntry(tx, id);
    if (action === 'accept' || action === 'promote') {
      if (!['pending', 'waitlisted'].includes(e.state))
        throw new AccessError('INVALID_ENTRY_STATE', 409);
      const { data } = await entryEligible(tx, e);
      if (
        data.maxEntries !== null &&
        (await countAccepted(tx, e.tournamentId)) >= data.maxEntries
      ) {
        if (e.state === 'pending' && data.waitingList) {
          await tx
            .update(s.tournamentEntry)
            .set({
              state: 'waitlisted',
              waitlistedAt: new Date(),
              revision: e.revision + 1,
              updatedAt: new Date(),
            })
            .where(eq(s.tournamentEntry.id, id));
          await history(
            tx,
            actor.user.id,
            'entry.waitlisted',
            { editionId: e.editionId, tournamentId: e.tournamentId, entryId: id },
            reason,
          );
          await notifyEntry(
            tx,
            e,
            'registration-waitlisted',
            `manual-waitlist:${id}:${e.revision + 1}`,
          );
          return;
        }
        throw new AccessError('TOURNAMENT_FULL', 409);
      }
      if (e.state === 'waitlisted') {
        const queue = await tx
          .select()
          .from(s.tournamentEntry)
          .where(
            and(
              eq(s.tournamentEntry.tournamentId, e.tournamentId),
              eq(s.tournamentEntry.state, 'waitlisted'),
            ),
          )
          .orderBy(s.tournamentEntry.waitlistedAt, s.tournamentEntry.id);
        for (const candidate of queue) {
          try {
            await entryEligible(tx, candidate);
          } catch {
            continue;
          }
          if (candidate.id !== id) throw new AccessError('WAITLIST_FIFO_REQUIRED', 409);
          break;
        }
      }
      await tx
        .update(s.tournamentEntry)
        .set({
          state: 'accepted',
          updatedAt: new Date(),
          revision: e.revision + 1,
          decidedBy: actor.user.id,
        })
        .where(eq(s.tournamentEntry.id, id));
      await history(
        tx,
        actor.user.id,
        'entry.accepted',
        { editionId: e.editionId, tournamentId: e.tournamentId, entryId: id },
        reason,
      );
      await notifyEntry(tx, e, 'registration-accepted', `admin-entry:${id}:${e.revision + 1}`);
    } else {
      await cancelEntryTx(
        tx,
        e,
        actor.user.id,
        reason,
        action === 'reject' ? 'rejected' : action === 'disqualify' ? 'disqualified' : 'cancelled',
      );
      await promoteAutomatic(tx, e.tournamentId);
    }
  });
}
export async function requestFormUpdate(
  actor: Principal,
  id: string,
  versionId: string,
  reason: string,
) {
  requireRecent(actor);
  decisionReason.parse(reason);
  const old = await findEntry(getDb(), id);
  await authorize(actor, 'entry.manage', {
    editionId: old.editionId,
    tournamentId: old.tournamentId,
  });
  return transaction(actor, old.editionId, async (tx) => {
    const e = await findEntry(tx, id);
    if (!submittedEntryStates.includes(e.state)) throw new AccessError('INVALID_ENTRY_STATE', 409);
    const [v] = await tx
      .select()
      .from(s.formVersion)
      .where(
        and(
          eq(s.formVersion.id, versionId),
          eq(s.formVersion.tournamentId, e.tournamentId),
          eq(s.formVersion.state, 'published'),
        ),
      );
    if (!v) throw new AccessError('INVALID_FORM_VERSION', 400);
    await tx
      .update(s.tournamentEntry)
      .set({
        formVersionId: versionId,
        state: e.state === 'accepted' ? 'pending' : e.state,
        updatedAt: new Date(),
        revision: e.revision + 1,
      })
      .where(eq(s.tournamentEntry.id, id));
    await tx
      .update(s.entryPlayer)
      .set({ active: false, confirmedAt: null })
      .where(eq(s.entryPlayer.entryId, id));
    await history(
      tx,
      actor.user.id,
      'entry.form-update-requested',
      { editionId: e.editionId, tournamentId: e.tournamentId, entryId: id },
      reason,
    );
    await notifyEntry(tx, e, 'actions-required', `form-refresh:${id}:${e.revision + 1}`);
    if (e.state === 'accepted') await promoteAutomatic(tx, e.tournamentId);
  });
}
export async function entryDetail(actor: Principal, id: string) {
  const tx = getDb(),
    e = await findEntry(tx, id);
  const [selected] = await tx
    .select()
    .from(s.entryPlayer)
    .where(and(eq(s.entryPlayer.entryId, id), eq(s.entryPlayer.userId, actor.user.id)));
  let owner = e.individualUserId === actor.user.id;
  if (e.teamId) {
    const t = await findTeam(tx, e.teamId);
    owner = t.captainUserId === actor.user.id;
  }
  if (!owner && !selected) throw new AccessError('NOT_FOUND', 404);
  const players = await tx
    .select({
      userId: s.entryPlayer.userId,
      position: s.entryPlayer.position,
      confirmedAt: s.entryPlayer.confirmedAt,
      regulationHash: s.entryPlayer.regulationHash,
      withdrawnAt: s.entryPlayer.withdrawnAt,
      nickname: s.profile.nickname,
      username: s.profile.username,
      avatarKey: s.profile.avatarKey,
    })
    .from(s.entryPlayer)
    .leftJoin(s.profile, eq(s.profile.userId, s.entryPlayer.userId))
    .where(eq(s.entryPlayer.entryId, id));
  const version = await formForEntry(tx, e),
    config = await tournamentConfig(tx, e.tournamentId, false);
  let writable = true;
  try {
    await entryConfig(tx, e);
  } catch (error) {
    if (error instanceof AccessError) writable = false;
    else throw error;
  }
  const financialIndicators: Record<string, boolean> = {};
  if (owner) {
    const { balance } = await import('../finance/service');
    for (const player of players) {
      const [order] = await tx
        .select()
        .from(s.financialOrder)
        .where(
          and(
            eq(s.financialOrder.editionId, e.editionId),
            eq(s.financialOrder.userId, player.userId),
          ),
        );
      const b = order ? await balance(tx, order.id) : null;
      financialIndicators[player.userId] =
        !!b && b.order.pricingComplete && b.order.exceptionState === 'none' && b.balanceCents === 0;
    }
  }
  return {
    entry: e,
    replacementConditions: config.data.replacementConditions,
    gameIdentifiers: config.data.gameIdentifiers,
    owner,
    players: players.map(({ avatarKey, ...p }) => ({
      ...p,
      avatar: avatarKey
        ? '/api/avatar?userId=' + encodeURIComponent(p.userId)
        : '/images/avatar-default.svg',
      needsConfirmation:
        !p.confirmedAt || p.regulationHash !== regulationHash('tournament', config.data),
    })),
    financialIndicators,
    writable,
    rosterLocked: rosterLocked(config.data),
    ownRulesCurrent: selected?.regulationHash === regulationHash('tournament', config.data),
    form: version
      ? {
          id: version.id,
          version: version.version,
          definition: formSchema.parse(version.definition),
        }
      : null,
    ownAnswers: await latestResponse(tx, e, 'individual', actor.user.id),
    collectiveAnswers: owner ? await latestResponse(tx, e, 'collective') : undefined,
    ownPlayer: selected,
    regulations: config.data.rules,
    eligibility: config.data.eligibility,
    rosterDeadline: config.data.rosterDeadline,
  };
}

export async function remindPlayers(actor: Principal, id: string, administrative = false) {
  const old = await findEntry(getDb(), id);
  if (administrative) {
    requireRecent(actor);
    await authorize(actor, 'entry.manage', {
      editionId: old.editionId,
      tournamentId: old.tournamentId,
    });
  }
  return transaction(actor, old.editionId, async (tx) => {
    const e = await findEntry(tx, id);
    if (!administrative) await ownEntry(tx, actor, e);
    const {
      tournament: { data },
    } = await entryConfig(tx, e);
    const players = await tx
      .select()
      .from(s.entryPlayer)
      .where(and(eq(s.entryPlayer.entryId, id), isNull(s.entryPlayer.withdrawnAt)));
    const day = new Date().toISOString().slice(0, 10);
    let count = 0;
    for (const p of players)
      if (!p.confirmedAt || p.regulationHash !== regulationHash('tournament', data)) {
        await notify(tx, p.userId, 'actions-required', `entry-reminder:${id}:${day}:${p.userId}`, {
          editionId: e.editionId,
          tournamentId: e.tournamentId,
          entryId: id,
          teamId: e.teamId,
        });
        count++;
      }
    await history(tx, actor.user.id, 'entry.actions-reminded', {
      editionId: e.editionId,
      tournamentId: e.tournamentId,
      entryId: id,
    });
    return { count };
  });
}
