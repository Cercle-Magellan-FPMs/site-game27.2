import { randomUUID } from 'node:crypto';
import { eq } from 'drizzle-orm';
import { getDb } from '../db';
import * as s from '../db/schema';
import { AccessError, type Principal } from '../auth/context';
import { authorize } from '../services/permissions';
import { localStorage } from '../cms/storage';
import { optimiseMedia } from '../cms/media';
import { captain, findTeam, member } from './teams';
import { editionConfig, history, requireActivation, transaction } from './common';
export async function uploadTeamLogo(actor: Principal, id: string, bytes: Buffer) {
  const t = await findTeam(getDb(), id);
  await captain(getDb(), actor, id);
  const processed = await optimiseMedia(bytes);
  if (processed.mime !== 'image/webp') throw new AccessError('INVALID_FILE', 400);
  const key = randomUUID() + '.webp',
    thumbnailKey = randomUUID() + '-thumb.webp';
  let previous = t;
  try {
    await localStorage.put(key, processed.bytes);
    await localStorage.put(thumbnailKey, processed.thumbnail);
    previous = await transaction(actor, t.editionId, async (tx) => {
      const current = await captain(tx, actor, id);
      const { data } = await editionConfig(tx, t.editionId);
      requireActivation(data);
      await tx
        .update(s.team)
        .set({ logoKey: key, logoThumbnailKey: thumbnailKey, updatedAt: new Date() })
        .where(eq(s.team.id, id));
      await history(tx, actor.user.id, 'team.logo-updated', { editionId: t.editionId, teamId: id });
      return current;
    });
  } catch (e) {
    await localStorage.remove(key);
    await localStorage.remove(thumbnailKey);
    throw e;
  }
  if (previous.logoKey) await localStorage.remove(previous.logoKey);
  if (previous.logoThumbnailKey) await localStorage.remove(previous.logoThumbnailKey);
}
export async function readTeamLogo(actor: Principal, id: string, thumbnail = false) {
  const tx = getDb(),
    t = await findTeam(tx, id);
  try {
    await member(tx, actor.user.id, id);
  } catch {
    try {
      await authorize(actor, 'registration.manage', { editionId: t.editionId });
    } catch {
      const entries = await tx
        .select()
        .from(s.tournamentEntry)
        .where(eq(s.tournamentEntry.teamId, id));
      let allowed = false;
      for (const e of entries)
        try {
          await authorize(actor, 'entry.manage', {
            editionId: e.editionId,
            tournamentId: e.tournamentId,
          });
          allowed = true;
          break;
        } catch {}
      if (!allowed) throw new AccessError('NOT_FOUND', 404);
    }
  }
  const key = thumbnail ? t.logoThumbnailKey : t.logoKey;
  if (!key) throw new AccessError('NOT_FOUND', 404);
  return localStorage.get(key);
}
