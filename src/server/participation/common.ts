import { and, eq, isNull, sql } from 'drizzle-orm';
import { getDb, type DbTransaction as Tx } from '../db';
import * as s from '../db/schema';
import { AccessError, type Principal } from '../auth/context';
import { backendConfig } from '../config';
import { normalisePhone } from '../services/profile';
import { editionInput, tournamentInput } from '../cms/model';
import { lockEdition } from './lock';
import { regulationHash, regulationSnapshot, inWindow } from './model';
export type Executor = Tx | ReturnType<typeof getDb>;
export async function liveUser(tx: Executor, id: string) {
  const [row] = await tx
    .select({ user: s.user, profile: s.profile })
    .from(s.user)
    .leftJoin(s.profile, eq(s.profile.userId, s.user.id))
    .where(eq(s.user.id, id));
  if (!row || row.user.disabledAt || row.user.deletionRequestedAt || !row.user.emailVerified)
    throw new AccessError('ACCOUNT_UNAVAILABLE');
  return row;
}
export async function editionConfig(tx: Executor, id: string, published = true) {
  const [row] = await tx
    .select()
    .from(s.cmsResource)
    .where(
      and(
        eq(s.cmsResource.id, id),
        eq(s.cmsResource.kind, 'edition'),
        isNull(s.cmsResource.deletedAt),
      ),
    );
  if (!row?.published || (published && row.state !== 'published'))
    throw new AccessError('REGISTRATION_CLOSED', 409);
  return { row, data: editionInput.parse(row.published) };
}
export async function tournamentConfig(tx: Executor, id: string, published = true) {
  const [row] = await tx
    .select()
    .from(s.cmsResource)
    .where(and(eq(s.cmsResource.id, id), eq(s.cmsResource.kind, 'tournament')));
  if (!row?.published || (published && (row.deletedAt || row.state !== 'published')))
    throw new AccessError('REGISTRATION_CLOSED', 409);
  const data = tournamentInput.parse(row.published);
  if (published && (!data.confirmed || !data.visible))
    throw new AccessError('REGISTRATION_CLOSED', 409);
  return { row, data };
}
export function requireActivation(data: { registrationEnabled: boolean }) {
  if (!backendConfig().eventRegistrationsEnabled || !data.registrationEnabled)
    throw new AccessError('EVENT_REGISTRATIONS_DISABLED', 409);
}
export function requireWindow(data: {
  registrationOpen: string | null;
  registrationClose: string | null;
}) {
  if (!inWindow(data.registrationOpen, data.registrationClose))
    throw new AccessError('REGISTRATION_CLOSED', 409);
}
export async function profileReady(tx: Executor, userId: string, editionId: string) {
  const u = await liveUser(tx, userId),
    { data } = await editionConfig(tx, editionId);
  for (const field of data.requiredProfileFields)
    if (!u.profile?.[field]) throw new AccessError('PROFILE_INCOMPLETE', 409);
  if (data.requiredProfileFields.includes('phone') && u.profile?.phone)
    normalisePhone(u.profile.phone, u.profile.phoneCountry);
  return u;
}
export async function acceptRegulation(
  tx: Tx,
  actor: Principal,
  editionId: string,
  tournamentId: string | null,
  data: Record<string, any>,
  accepted: boolean,
) {
  if (!accepted) throw new AccessError('REGULATION_ACCEPTANCE_REQUIRED', 400);
  const hash = regulationHash(tournamentId ? 'tournament' : 'edition', data);
  await tx
    .insert(s.regulationAcceptance)
    .values({
      userId: actor.user.id,
      editionId,
      tournamentId,
      hash,
      snapshot: regulationSnapshot(tournamentId ? 'tournament' : 'edition', data),
      language: actor.user.language,
    })
    .onConflictDoNothing();
  return hash;
}
export async function hasAcceptance(
  tx: Executor,
  userId: string,
  editionId: string,
  tournamentId: string | null,
  data: Record<string, any>,
) {
  const hash = regulationHash(tournamentId ? 'tournament' : 'edition', data);
  const [r] = await tx
    .select({ id: s.regulationAcceptance.id })
    .from(s.regulationAcceptance)
    .where(
      and(
        eq(s.regulationAcceptance.userId, userId),
        eq(s.regulationAcceptance.editionId, editionId),
        tournamentId
          ? eq(s.regulationAcceptance.tournamentId, tournamentId)
          : isNull(s.regulationAcceptance.tournamentId),
        eq(s.regulationAcceptance.hash, hash),
      ),
    );
  return !!r;
}
export async function history(
  tx: Tx,
  actorId: string | null,
  action: string,
  scope: {
    editionId: string;
    tournamentId?: string | null;
    teamId?: string | null;
    entryId?: string;
    eventRegistrationId?: string;
    invitationId?: string;
  },
  reason?: string,
) {
  await tx.insert(s.registrationHistory).values({ ...scope, actorId, action, reason });
  await tx.insert(s.auditEvent).values({
    actorId,
    action: 'participation.' + action,
    resourceId: scope.entryId || scope.teamId || scope.eventRegistrationId || scope.invitationId,
    editionId: scope.editionId,
    tournamentId: scope.tournamentId,
  });
}
export async function transaction<T>(
  actor: Principal,
  editionId: string,
  work: (tx: Tx) => Promise<T>,
) {
  return getDb().transaction(async (tx) => {
    await lockEdition(tx, editionId);
    await liveUser(tx, actor.user.id);
    const result = await work(tx);
    const { reconcileEdition } = await import('../finance/service');
    await reconcileEdition(tx, editionId, actor);
    return result;
  });
}
export const countAccepted = async (tx: Executor, tournamentId: string) =>
  (
    await tx
      .select({ count: sql<number>`count(*)::int` })
      .from(s.tournamentEntry)
      .where(
        and(
          eq(s.tournamentEntry.tournamentId, tournamentId),
          eq(s.tournamentEntry.state, 'accepted'),
        ),
      )
  )[0].count;
