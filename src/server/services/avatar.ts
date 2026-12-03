import sharp from 'sharp';
import { randomUUID } from 'node:crypto';
import { and, eq, isNull } from 'drizzle-orm';
import { z } from 'zod';
import { getDb } from '../db';
import * as s from '../db/schema';
import { AccessError } from '../auth/context';
import { localStorage } from '../cms/storage';
export const MAX_AVATAR = 5 * 1024 * 1024;
export const avatarCrop = z
  .object({
    x: z.number().min(0).max(1),
    y: z.number().min(0).max(1),
    zoom: z.number().min(1).max(4),
  })
  .strict();
let processing = 0;
export async function optimiseAvatar(bytes: Buffer, crop: unknown) {
  const c = avatarCrop.parse(crop);
  if (!bytes.length || bytes.length > MAX_AVATAR) throw new AccessError('INVALID_FILE', 400);
  const magic =
    (bytes[0] === 255 && bytes[1] === 216) ||
    bytes.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10])) ||
    (bytes.subarray(0, 4).toString() === 'RIFF' && bytes.subarray(8, 12).toString() === 'WEBP');
  if (!magic) throw new AccessError('INVALID_FILE', 400);
  if (processing >= 2) throw new AccessError('MEDIA_BUSY', 429);
  processing++;
  try {
    const image = sharp(bytes, { limitInputPixels: 16000000, failOn: 'warning' });
    const meta = await image.metadata();
    if (
      !meta.width ||
      !meta.height ||
      meta.width > 4096 ||
      meta.height > 4096 ||
      (meta.pages || 1) !== 1
    )
      throw new AccessError('INVALID_FILE', 400);
    const rotated = (meta.orientation || 1) >= 5;
    const width = rotated ? meta.height : meta.width,
      height = rotated ? meta.width : meta.height;
    const size = Math.max(1, Math.floor(Math.min(width, height) / c.zoom));
    return await image
      .rotate()
      .extract({
        left: Math.floor((width - size) * c.x),
        top: Math.floor((height - size) * c.y),
        width: size,
        height: size,
      })
      .resize(256, 256)
      .webp({ quality: 82 })
      .toBuffer();
  } catch (e) {
    if (e instanceof AccessError) throw e;
    throw new AccessError('INVALID_FILE', 400);
  } finally {
    processing--;
  }
}
async function removeFile(key: string) {
  try {
    await localStorage.remove(key);
  } catch {
    console.warn('Avatar orphan cleanup required');
  }
}
export async function replaceAvatar(userId: string, bytes: Buffer, crop: unknown) {
  const output = await optimiseAvatar(bytes, crop),
    key = randomUUID() + '.webp';
  await localStorage.put(key, output);
  let previous: string | null = null;
  try {
    await getDb().transaction(async (tx) => {
      const [owner] = await tx
        .select({ id: s.user.id })
        .from(s.user)
        .where(and(eq(s.user.id, userId), isNull(s.user.disabledAt)))
        .for('update');
      if (!owner) throw new AccessError('UNAUTHENTICATED', 401);
      const [profile] = await tx
        .select({ key: s.profile.avatarKey })
        .from(s.profile)
        .where(eq(s.profile.userId, userId));
      previous = profile?.key || null;
      await tx
        .insert(s.profile)
        .values({ userId, avatarKey: key })
        .onConflictDoUpdate({ target: s.profile.userId, set: { avatarKey: key } });
      await tx.insert(s.auditEvent).values({
        actorId: userId,
        targetUserId: userId,
        action: 'profile.avatar-replaced',
        resourceId: userId,
      });
    });
  } catch (e) {
    await removeFile(key);
    throw e;
  }
  if (previous) await removeFile(previous);
  return { url: '/api/avatar?userId=' + encodeURIComponent(userId) + '&v=' + randomUUID() };
}
export async function deleteAvatar(userId: string) {
  let previous: string | null = null;
  await getDb().transaction(async (tx) => {
    await tx.select({ id: s.user.id }).from(s.user).where(eq(s.user.id, userId)).for('update');
    const [profile] = await tx
      .select({ key: s.profile.avatarKey })
      .from(s.profile)
      .where(eq(s.profile.userId, userId));
    previous = profile?.key || null;
    if (!previous) return;
    await tx.update(s.profile).set({ avatarKey: null }).where(eq(s.profile.userId, userId));
    await tx.insert(s.auditEvent).values({
      actorId: userId,
      targetUserId: userId,
      action: 'profile.avatar-deleted',
      resourceId: userId,
    });
  });
  if (previous) await removeFile(previous);
}
export async function readAvatar(userId: string) {
  const [record] = await getDb()
    .select({ key: s.profile.avatarKey })
    .from(s.profile)
    .innerJoin(s.user, eq(s.profile.userId, s.user.id))
    .where(and(eq(s.profile.userId, userId), isNull(s.user.disabledAt)));
  if (!record?.key) throw new AccessError('NOT_FOUND', 404);
  try {
    return await localStorage.get(record.key);
  } catch {
    throw new AccessError('NOT_FOUND', 404);
  }
}
