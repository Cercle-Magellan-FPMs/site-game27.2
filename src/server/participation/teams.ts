import { and, eq, isNull, desc } from 'drizzle-orm';
import { createHmac, randomUUID } from 'node:crypto';
import { z } from 'zod';
import { getDb } from '../db';
import * as s from '../db/schema';
import { AccessError, requireRecent, type Principal } from '../auth/context';
import { backendConfig } from '../config';
import {
  editionConfig,
  history,
  liveUser,
  requireActivation,
  transaction,
  type Executor,
} from './common';
import { teamName, teamNameKey } from './model';
import { notify, notifyMembers } from './notifications';
import { limit } from '../services/rate-limit';
export const invitationEmailHash = (email: string) =>
  createHmac('sha256', backendConfig().authSecret)
    .update('game-team-invitation:v1:' + email.trim().toLowerCase())
    .digest('hex');
export async function findTeam(tx: Executor, id: string) {
  const [row] = await tx.select().from(s.team).where(eq(s.team.id, id));
  if (!row) throw new AccessError('NOT_FOUND', 404);
  return row;
}
export async function captain(tx: Executor, actor: Principal, id: string) {
  const row = await findTeam(tx, id);
  if (row.state !== 'active' || row.captainUserId !== actor.user.id)
    throw new AccessError('TEAM_CAPTAIN_REQUIRED');
  return row;
}
export async function member(tx: Executor, userId: string, teamId: string) {
  const [m] = await tx
    .select()
    .from(s.teamMembership)
    .where(
      and(
        eq(s.teamMembership.teamId, teamId),
        eq(s.teamMembership.userId, userId),
        isNull(s.teamMembership.leftAt),
      ),
    );
  if (!m) throw new AccessError('TEAM_MEMBERSHIP_REQUIRED');
  return m;
}
export async function createTeam(actor: Principal, editionId: string, name: string) {
  name = teamName.parse(name).replace(/\s+/g, ' ');
  return transaction(actor, editionId, async (tx) => {
    const { data } = await editionConfig(tx, editionId);
    requireActivation(data);
    const [row] = await tx
      .insert(s.team)
      .values({ editionId, name, nameKey: teamNameKey(name), captainUserId: actor.user.id })
      .returning();
    await tx.insert(s.teamMembership).values({ editionId, teamId: row.id, userId: actor.user.id });
    await history(tx, actor.user.id, 'team.created', { editionId, teamId: row.id });
    return row;
  });
}
export async function renameTeam(actor: Principal, id: string, name: string) {
  name = teamName.parse(name).replace(/\s+/g, ' ');
  const old = await findTeam(getDb(), id);
  return transaction(actor, old.editionId, async (tx) => {
    await captain(tx, actor, id);
    const { data } = await editionConfig(tx, old.editionId);
    requireActivation(data);
    await tx
      .update(s.team)
      .set({ name, nameKey: teamNameKey(name), updatedAt: new Date() })
      .where(eq(s.team.id, id));
    await history(tx, actor.user.id, 'team.renamed', { editionId: old.editionId, teamId: id });
  });
}
export async function invitePlayer(
  actor: Principal,
  id: string,
  target: { playerId?: string; email?: string },
) {
  const input = z
    .object({
      playerId: z.string().min(1).max(100).optional(),
      email: z.email().max(254).optional(),
    })
    .strict()
    .refine((v) => !!v.playerId !== !!v.email)
    .parse(target);
  const t = await findTeam(getDb(), id);
  await limit('team-invite:' + actor.user.id, 10, 86400000);
  return transaction(actor, t.editionId, async (tx) => {
    await captain(tx, actor, id);
    const { data } = await editionConfig(tx, t.editionId);
    requireActivation(data);
    let recipient: string | undefined;
    if (input.playerId) {
      try {
        recipient = (await liveUser(tx, input.playerId)).user.id;
      } catch {
        return { ok: true };
      }
    } else {
      const [u] = await tx
        .select({ id: s.user.id })
        .from(s.user)
        .where(eq(s.user.email, input.email!.trim().toLowerCase()));
      if (u) {
        try {
          recipient = (await liveUser(tx, u.id)).user.id;
        } catch {}
      }
    }
    if (recipient === actor.user.id) return { ok: true };
    const emailHash = input.email ? invitationEmailHash(input.email) : undefined;
    const existing = await tx
      .select()
      .from(s.teamInvitation)
      .where(
        and(
          eq(s.teamInvitation.teamId, id),
          eq(s.teamInvitation.state, 'pending'),
          emailHash
            ? eq(s.teamInvitation.targetEmailHash, emailHash)
            : eq(s.teamInvitation.targetUserId, recipient!),
        ),
      );
    if (existing.some((i) => i.expiresAt.getTime() > Date.now())) return { ok: true };
    const [invitation] = await tx
      .insert(s.teamInvitation)
      .values({
        editionId: t.editionId,
        teamId: id,
        invitedBy: actor.user.id,
        targetUserId: emailHash ? null : recipient,
        targetEmailHash: emailHash,
        expiresAt: new Date(Date.now() + data.invitationTtlHours * 3600000),
      })
      .returning();
    await history(tx, actor.user.id, 'invitation.created', {
      editionId: t.editionId,
      teamId: id,
      invitationId: invitation.id,
    });
    if (recipient)
      await notify(
        tx,
        recipient,
        'team-invitation',
        'invitation:' + invitation.id,
        { editionId: t.editionId, teamId: id },
        { invitationId: invitation.id },
      );
    // Email invitations never reveal whether an address already has an account.
    return { ok: true };
  });
}
export async function answerInvitation(actor: Principal, id: string, action: 'accept' | 'decline') {
  const [old] = await getDb().select().from(s.teamInvitation).where(eq(s.teamInvitation.id, id));
  if (!old) throw new AccessError('NOT_FOUND', 404);
  return transaction(actor, old.editionId, async (tx) => {
    const [inv] = await tx.select().from(s.teamInvitation).where(eq(s.teamInvitation.id, id));
    if (
      inv.targetUserId !== actor.user.id &&
      inv.targetEmailHash !== invitationEmailHash(actor.user.email)
    )
      throw new AccessError('NOT_FOUND', 404);
    if (inv.state !== 'pending') throw new AccessError('INVITATION_USED', 409);
    if (inv.expiresAt.getTime() <= Date.now()) throw new AccessError('INVITATION_EXPIRED', 409);
    const t = await findTeam(tx, inv.teamId);
    if (t.state !== 'active') throw new AccessError('TEAM_CLOSED', 409);
    if (action === 'accept') {
      const { data } = await editionConfig(tx, t.editionId);
      requireActivation(data);
      const [oldMember] = await tx
        .select()
        .from(s.teamMembership)
        .where(and(eq(s.teamMembership.teamId, t.id), eq(s.teamMembership.userId, actor.user.id)));
      if (oldMember && !oldMember.leftAt) throw new AccessError('ALREADY_TEAM_MEMBER', 409);
      await tx
        .insert(s.teamMembership)
        .values({ editionId: t.editionId, teamId: t.id, userId: actor.user.id })
        .onConflictDoUpdate({
          target: [s.teamMembership.teamId, s.teamMembership.userId],
          set: { leftAt: null, joinedAt: new Date() },
        });
    }
    await tx
      .update(s.teamInvitation)
      .set({ state: action === 'accept' ? 'accepted' : 'declined', answeredAt: new Date() })
      .where(eq(s.teamInvitation.id, id));
    await history(
      tx,
      actor.user.id,
      'invitation.' + (action === 'accept' ? 'accepted' : 'declined'),
      { editionId: t.editionId, teamId: t.id, invitationId: id },
    );
    await notify(
      tx,
      t.captainUserId!,
      action === 'accept' ? 'invitation-accepted' : 'invitation-declined',
      'invitation-answer:' + id,
      { editionId: t.editionId, teamId: t.id },
    );
  });
}
export async function revokeInvitation(actor: Principal, id: string) {
  const [old] = await getDb().select().from(s.teamInvitation).where(eq(s.teamInvitation.id, id));
  if (!old) throw new AccessError('NOT_FOUND', 404);
  return transaction(actor, old.editionId, async (tx) => {
    await captain(tx, actor, old.teamId);
    const [updated] = await tx
      .update(s.teamInvitation)
      .set({ state: 'revoked', answeredAt: new Date() })
      .where(and(eq(s.teamInvitation.id, id), eq(s.teamInvitation.state, 'pending')))
      .returning();
    if (!updated) throw new AccessError('INVITATION_USED', 409);
    await history(tx, actor.user.id, 'invitation.revoked', {
      editionId: old.editionId,
      teamId: old.teamId,
      invitationId: id,
    });
  });
}
export async function transferCaptain(actor: Principal, id: string, userId: string) {
  requireRecent(actor);
  const old = await findTeam(getDb(), id);
  return transaction(actor, old.editionId, async (tx) => {
    const t = await captain(tx, actor, id);
    await member(tx, userId, id);
    await liveUser(tx, userId);
    await tx
      .update(s.team)
      .set({ captainUserId: userId, updatedAt: new Date() })
      .where(eq(s.team.id, id));
    await history(tx, actor.user.id, 'team.captain-transferred', {
      editionId: t.editionId,
      teamId: id,
    });
    await notifyMembers(tx, id, 'captain-transferred', 'captain:' + id + ':' + randomUUID());
  });
}
export async function leaveTeam(actor: Principal, id: string, excludeUserId?: string) {
  const old = await findTeam(getDb(), id);
  return transaction(actor, old.editionId, async (tx) => {
    const t = excludeUserId ? await captain(tx, actor, id) : await findTeam(tx, id),
      target = excludeUserId || actor.user.id;
    await member(tx, target, id);
    if (t.captainUserId === target && t.state === 'active')
      throw new AccessError('CAPTAIN_TRANSFER_REQUIRED', 409);
    await tx
      .update(s.teamMembership)
      .set({ leftAt: new Date() })
      .where(and(eq(s.teamMembership.teamId, id), eq(s.teamMembership.userId, target)));
    await history(tx, actor.user.id, excludeUserId ? 'team.member-excluded' : 'team.member-left', {
      editionId: t.editionId,
      teamId: id,
    });
    await notify(
      tx,
      target,
      'team-changed',
      'team-left:' + id + ':' + target + ':' + randomUUID(),
      { editionId: t.editionId, teamId: id },
    );
    // EntryPlayer rows intentionally remain historical snapshots.
  });
}
export async function teamDetail(actor: Principal, id: string) {
  const tx = getDb(),
    t = await findTeam(tx, id);
  await member(tx, actor.user.id, id);
  const members = await tx
    .select({
      userId: s.teamMembership.userId,
      nickname: s.profile.nickname,
      username: s.profile.username,
      avatarKey: s.profile.avatarKey,
    })
    .from(s.teamMembership)
    .leftJoin(s.profile, eq(s.profile.userId, s.teamMembership.userId))
    .where(and(eq(s.teamMembership.teamId, id), isNull(s.teamMembership.leftAt)));
  const invitations =
    t.captainUserId === actor.user.id
      ? await tx
          .select({
            id: s.teamInvitation.id,
            state: s.teamInvitation.state,
            expiresAt: s.teamInvitation.expiresAt,
            createdAt: s.teamInvitation.createdAt,
          })
          .from(s.teamInvitation)
          .where(eq(s.teamInvitation.teamId, id))
          .orderBy(desc(s.teamInvitation.createdAt))
          .limit(100)
      : [];
  return {
    id: t.id,
    editionId: t.editionId,
    name: t.name,
    state: t.state,
    captainUserId: t.captainUserId,
    logo: t.logoKey ? '/team-media/' + t.id : undefined,
    members: members.map(({ avatarKey, ...m }) => ({
      ...m,
      label: m.nickname || m.username || 'Player',
      avatar: avatarKey
        ? '/api/avatar?userId=' + encodeURIComponent(m.userId)
        : '/images/avatar-default.svg',
    })),
    invitations: invitations.map((i) => ({
      ...i,
      state: i.state === 'pending' && i.expiresAt.getTime() <= Date.now() ? 'expired' : i.state,
    })),
  };
}
