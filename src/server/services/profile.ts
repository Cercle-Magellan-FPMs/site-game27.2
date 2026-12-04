import { canonicalUsername } from '../../lib/username';
import { AccessError } from '../auth/context';
import { z } from 'zod';
import { parsePhoneNumberFromString, getCountries, type CountryCode } from 'libphonenumber-js';
import { eq, sql } from 'drizzle-orm';
import { getDb } from '../db';
import * as s from '../db/schema';
export function normalisePhone(input: string, country: string = 'BE') {
  if (!input.trim()) return null;
  const number = parsePhoneNumberFromString(input, country as CountryCode);
  if (!number?.isValid()) throw new Error('INVALID_PHONE');
  return number.number;
}
export const profileInput = z
  .object({
    firstName: z.string().trim().min(1).max(80),
    lastName: z.string().trim().min(1).max(80),
    nickname: z.string().trim().max(80).optional().default(''),
    username: z.string().max(80).optional(),
    bio: z.string().trim().max(280).optional(),
    discoverable: z.boolean().optional(),
    discord: z.string().trim().max(80).optional().default(''),
    phone: z.string().max(30).optional().default(''),
    phoneCountry: z.enum(getCountries()).default('BE'),
    language: z.enum(['fr', 'en']),
  })
  .strict();
export async function updateProfile(userId: string, input: unknown, auditActorId?: string) {
  const d = profileInput.parse(input);
  const phone = normalisePhone(d.phone, d.phoneCountry);
  await getDb().transaction(async (tx) => {
    const [owner] = await tx
      .select({ id: s.user.id })
      .from(s.user)
      .where(eq(s.user.id, userId))
      .for('update');
    if (!owner) throw new AccessError('NOT_FOUND', 404);
    const [previous] = await tx.select().from(s.profile).where(eq(s.profile.userId, userId));
    let username = previous?.username || null;
    if (d.username !== undefined) {
      if (!d.username.trim() && !username) username = null;
      else {
        try {
          username = canonicalUsername(d.username);
        } catch {
          throw new AccessError('INVALID_USERNAME', 400);
        }
        // Transaction-wide name lock serialises claims across different accounts.
        await tx.execute(
          sql`select pg_advisory_xact_lock(hashtextextended(${'username:' + username}, 0))`,
        );
        await tx.insert(s.usernameClaim).values({ username, userId }).onConflictDoNothing();
        const [claim] = await tx
          .select()
          .from(s.usernameClaim)
          .where(eq(s.usernameClaim.username, username));
        if (claim?.userId !== userId) throw new AccessError('USERNAME_TAKEN', 409);
      }
    }
    const identity = {
      username,
      bio: d.bio !== undefined ? d.bio || null : previous?.bio || null,
      discoverable: d.discoverable ?? previous?.discoverable ?? false,
    };
    if (username !== (previous?.username || null))
      await tx.insert(s.auditEvent).values({
        actorId: auditActorId || userId,
        targetUserId: userId,
        action: 'profile.username-changed',
        resourceId: userId,
      });
    await tx
      .update(s.user)
      .set({
        firstName: d.firstName,
        lastName: d.lastName,
        name: `${d.firstName} ${d.lastName}`,
        language: d.language,
        updatedAt: new Date(),
      })
      .where(eq(s.user.id, userId));
    await tx
      .insert(s.profile)
      .values({
        userId,
        ...identity,
        nickname: d.nickname || null,
        discord: d.discord || null,
        phone,
        phoneCountry: d.phoneCountry,
      })
      .onConflictDoUpdate({
        target: s.profile.userId,
        set: {
          ...identity,
          nickname: d.nickname || null,
          discord: d.discord || null,
          phone,
          phoneCountry: d.phoneCountry,
        },
      });
    if (auditActorId)
      await tx
        .insert(s.auditEvent)
        .values({
          actorId: auditActorId,
          targetUserId: userId,
          action: 'admin.user-profile-updated',
          resourceId: userId,
        });
  });
}
