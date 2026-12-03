import { and, eq, ilike, isNull, ne, or, sql } from 'drizzle-orm';
import { z } from 'zod';
import { getDb } from '../db';
import * as s from '../db/schema';
import { AccessError, type Principal } from '../auth/context';
import { limit } from './rate-limit';
export async function searchPlayers(actor: Principal, input: unknown) {
  const query = z
    .string()
    .max(80)
    .transform((value) => value.normalize('NFKC').trim())
    .pipe(z.string().min(3).max(40))
    .parse(input);
  const [active] = await getDb()
    .select({ id: s.user.id })
    .from(s.user)
    .where(
      and(eq(s.user.id, actor.user.id), eq(s.user.emailVerified, true), isNull(s.user.disabledAt)),
    );
  if (!active) throw new AccessError('UNAUTHENTICATED', 401);
  await limit('player-search:' + actor.user.id, 30);
  const exact = query.replace(/^@/, '').toLowerCase();
  const pattern = '%' + exact.replace(/[\\%_]/g, '\\$&') + '%';
  const rows = await getDb()
    .select({
      id: s.user.id,
      username: s.profile.username,
      nickname: s.profile.nickname,
      hasAvatar: sql<boolean>`${s.profile.avatarKey} is not null`,
    })
    .from(s.profile)
    .innerJoin(s.user, eq(s.user.id, s.profile.userId))
    .where(
      and(
        ne(s.user.id, actor.user.id),
        eq(s.user.emailVerified, true),
        isNull(s.user.disabledAt),
        isNull(s.user.deletionRequestedAt),
        or(
          eq(s.profile.username, exact),
          and(
            eq(s.profile.discoverable, true),
            or(
              ilike(s.profile.username, pattern),
              ilike(s.profile.nickname, pattern),
              sql`lower(${s.profile.discord})=${exact}`,
            ),
          ),
        ),
      ),
    )
    .orderBy(s.profile.username, s.profile.nickname, s.user.id)
    .limit(10);
  return rows.map(({ hasAvatar, ...row }) => ({
    ...row,
    avatar: hasAvatar
      ? '/api/avatar?userId=' + encodeURIComponent(row.id)
      : '/images/avatar-default.svg',
  }));
}
