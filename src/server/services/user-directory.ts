import { userScopeFilter } from './user-scope';
import { and, asc, desc, eq, ilike, inArray, isNull, or, sql, type SQL } from 'drizzle-orm';
import { z } from 'zod';
import { getDb } from '../db';
import * as s from '../db/schema';
import { AccessError, type Principal } from '../auth/context';
import { authorize, effectivePermissions } from './permissions';
import { limit } from './rate-limit';
export const directoryInput = z
  .object({
    editionId: z.uuid().optional(),
    tournamentId: z.uuid().optional(),
    q: z
      .string()
      .max(200)
      .transform((value) => value.normalize('NFKC').trim())
      .pipe(z.string().max(100))
      .default(''),
    roleId: z.uuid().optional(),
    status: z.enum(['active', 'disabled', 'deletion-requested']).optional(),
    verified: z.boolean().optional(),
    mfa: z.boolean().optional(),
    accountType: z.enum(['email', 'discord', 'local']).optional(),
    sort: z.enum(['username', 'created', 'activity']).default('created'),
    direction: z.enum(['asc', 'desc']).default('desc'),
    page: z.number().int().min(1).max(100000).default(1),
    pageSize: z.union([z.literal(25), z.literal(50)]).default(25),
  })
  .strict();
const lastActivity = sql<Date | null>`(select max(ds.updated_at) from auth_session ds where ds.user_id=${s.user.id})`;
export async function queryUsers(actor: Principal, input: unknown) {
  const d = directoryInput.parse(input),
    db = getDb();
  await authorize(actor, 'users.read', { editionId: d.editionId, tournamentId: d.tournamentId });
  const rights = await effectivePermissions(actor.user.id);
  const global = rights.some((r) => r.scope === 'platform' && r.permission === 'users.manage');
  if (!global && (d.mfa !== undefined || d.sort === 'activity' || d.accountType !== undefined))
    throw new AccessError('FORBIDDEN');
  if (d.tournamentId && !d.editionId) throw new AccessError('INVALID_SCOPE', 400);
  if (d.editionId) {
    const [edition] = await db
      .select({ id: s.edition.id })
      .from(s.edition)
      .where(eq(s.edition.id, d.editionId));
    if (!edition) throw new AccessError('NOT_FOUND', 404);
  }
  const editionWide =
    global ||
    rights.some(
      (r) => r.permission === 'users.read' && r.scope === 'edition' && r.editionId === d.editionId,
    );
  const tournaments = await db
    .select({
      id: s.tournament.id,
      editionId: s.tournament.editionId,
      name: s.tournament.name,
      editionName: s.edition.name,
    })
    .from(s.tournament)
    .innerJoin(s.edition, eq(s.edition.id, s.tournament.editionId))
    .where(
      and(
        d.editionId ? eq(s.tournament.editionId, d.editionId) : undefined,
        !editionWide && d.tournamentId ? eq(s.tournament.id, d.tournamentId) : undefined,
      ),
    );
  if (d.tournamentId && !tournaments.some((t) => t.id === d.tournamentId))
    throw new AccessError('INVALID_SCOPE', 400);
  const roles = await db
    .select()
    .from(s.roleDefinition)
    .where(
      global
        ? undefined
        : or(
            eq(s.roleDefinition.name, 'user'),
            eq(s.roleDefinition.scope, 'edition'),
            inArray(
              s.roleDefinition.tournamentId,
              tournaments.map((t) => t.id),
            ),
          ),
    );
  if (d.roleId && !roles.some((r) => r.id === d.roleId)) throw new AccessError('FORBIDDEN');
  await limit('admin-user-directory:' + actor.user.id, 30);
  const filters: SQL[] = [];
  if (d.editionId) {
    // Listing a scoped directory requires an actual relationship to that edition.
    // Selecting an external organiser remains possible through the private player picker.
    filters.push(userScopeFilter(d.editionId, d.tournamentId));
  } else if (!global) throw new AccessError('INVALID_SCOPE', 400);
  if (d.q) {
    const pattern = '%' + d.q.replace(/[\\%_]/g, '\\$&') + '%';
    filters.push(
      or(
        ilike(s.profile.username, pattern),
        ilike(s.profile.nickname, pattern),
        ...(global
          ? [
              ilike(s.user.firstName, pattern),
              ilike(s.user.lastName, pattern),
              ilike(s.user.email, pattern),
            ]
          : []),
      )!,
    );
  }
  if (d.roleId) {
    const role = roles.find((r) => r.id === d.roleId)!;
    filters.push(
      sql`exists(select 1 from role_assignment da where da.user_id=${s.user.id} and da.role_id=${d.roleId} ${d.editionId && role.scope !== 'platform' ? sql`and da.edition_id=${d.editionId}` : sql``})`,
    );
  }
  if (d.status === 'active') filters.push(isNull(s.user.disabledAt));
  if (d.status === 'disabled') filters.push(sql`${s.user.disabledAt} is not null`);
  if (d.status === 'deletion-requested')
    filters.push(sql`${s.user.deletionRequestedAt} is not null`);
  if (d.verified !== undefined) filters.push(eq(s.user.emailVerified, d.verified));
  if (d.mfa !== undefined) filters.push(eq(s.user.twoFactorEnabled, d.mfa));
  if (d.accountType === 'local') filters.push(sql`false`); // Not supported by the stable auth contract; never synthesize an email.
  if (d.accountType === 'discord')
    filters.push(
      sql`exists(select 1 from auth_account da where da.user_id=${s.user.id} and da.provider_id='discord')`,
    );
  if (d.accountType === 'email')
    filters.push(
      sql`exists(select 1 from auth_account da where da.user_id=${s.user.id} and da.provider_id='credential')`,
    );
  const where = and(...filters),
    sort =
      d.sort === 'username'
        ? sql`lower(coalesce(${s.profile.username}, ${s.profile.nickname}, ''))`
        : d.sort === 'activity'
          ? lastActivity
          : s.user.createdAt;
  const ordered = d.direction === 'asc' ? asc(sort) : desc(sort);
  const result = await db.transaction(
    async (tx) => {
      const [count] = await tx
        .select({ total: sql<number>`count(*)::int` })
        .from(s.user)
        .leftJoin(s.profile, eq(s.profile.userId, s.user.id))
        .where(where);
      const rows = await tx
        .select({
          id: s.user.id,
          username: s.profile.username,
          nickname: s.profile.nickname,
          avatarKey: s.profile.avatarKey,
          createdAt: s.user.createdAt,
          emailVerified: s.user.emailVerified,
          disabledAt: s.user.disabledAt,
          deletionRequestedAt: s.user.deletionRequestedAt,
          ...(global
            ? {
                firstName: s.user.firstName,
                lastName: s.user.lastName,
                email: s.user.email,
                twoFactorEnabled: s.user.twoFactorEnabled,
                lastActivity,
              }
            : {}),
        })
        .from(s.user)
        .leftJoin(s.profile, eq(s.profile.userId, s.user.id))
        .where(where)
        .orderBy(ordered, asc(s.user.id))
        .limit(d.pageSize)
        .offset((d.page - 1) * d.pageSize);
      return {
        total: count.total,
        rows: rows.map(({ avatarKey, ...row }) => ({
          ...row,
          avatar:
            avatarKey && !row.disabledAt
              ? '/api/avatar?userId=' + encodeURIComponent(row.id)
              : '/images/avatar-default.svg',
        })),
      };
    },
    { isolationLevel: 'repeatable read', accessMode: 'read only' },
  );
  return {
    global,
    editionId: d.editionId,
    tournamentId: d.tournamentId,
    roles,
    tournaments,
    ...result,
    page: d.page,
    pageSize: d.pageSize,
    pages: Math.ceil(result.total / d.pageSize),
  };
}
