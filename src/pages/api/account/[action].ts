import type { APIRoute } from 'astro';
import { z } from 'zod';
import { and, eq, sql } from 'drizzle-orm';
import { requireUser, requireRecent, AccessError } from '../../../server/auth/context';
import { getAuth } from '../../../server/auth';
import { getDb } from '../../../server/db';
import * as s from '../../../server/db/schema';
import { baseRoles } from '../../../server/db/resource-ids';
import { body, failure } from '../../../server/http';
import { handleUnavailableUser } from '../../../server/participation/lifecycle';
import { updateProfile } from '../../../server/services/profile';
import { effectivePermissions } from '../../../server/services/permissions';
import { limit } from '../../../server/services/rate-limit';
export const GET: APIRoute = async ({ request, params }) => {
  try {
    const p = await requireUser(request.headers);
    const db = getDb();
    if (params.action !== 'state') throw new AccessError('NOT_FOUND', 404);
    const [profile] = await db.select().from(s.profile).where(eq(s.profile.userId, p.user.id));
    const sessions = await db
      .select({
        id: s.session.id,
        createdAt: s.session.createdAt,
        expiresAt: s.session.expiresAt,
        userAgent: s.session.userAgent,
      })
      .from(s.session)
      .where(eq(s.session.userId, p.user.id));
    const roles = await effectivePermissions(p.user.id);
    return Response.json({
      user: {
        id: p.user.id,
        email: p.user.email,
        firstName: p.user.firstName,
        lastName: p.user.lastName,
        language: p.user.language,
        twoFactorEnabled: p.user.twoFactorEnabled,
      },
      profile,
      sessions,
      currentSessionId: p.session.id,
      administrative: roles.some((r) => r.administrative),
      scopes: roles
        .filter((r) => r.administrative)
        .map((r) => ({ scope: r.scope, editionId: r.editionId, tournamentId: r.tournamentId })),
    });
  } catch (e) {
    return failure(e);
  }
};
export const POST: APIRoute = async ({ request, params }) => {
  try {
    const input = await body(request);
    const p = await requireUser(request.headers);
    await limit('account:' + p.user.id, 60);
    const db = getDb();
    switch (params.action) {
      case 'profile':
        await updateProfile(p.user.id, input);
        break;
      case 'step-up': {
        await limit('stepup:' + p.user.id, 5);
        const { password } = z
          .object({ password: z.string().min(1).max(128) })
          .strict()
          .parse(input);
        await getAuth().api.verifyPassword({ headers: request.headers, body: { password } });
        await db
          .update(s.session)
          .set({ stepUpAt: new Date() })
          .where(eq(s.session.id, p.session.id));
        break;
      }
      case 'revoke-session': {
        requireRecent(p);
        const { sessionId } = z.object({ sessionId: z.uuid() }).strict().parse(input);
        await db
          .delete(s.session)
          .where(and(eq(s.session.id, sessionId), eq(s.session.userId, p.user.id)));
        break;
      }
      case 'request-deletion': {
        requireRecent(p);
        z.object({ confirm: z.literal(true) })
          .strict()
          .parse(input);
        await db.transaction(async (tx) => {
          await tx.execute(sql`select pg_advisory_xact_lock(270027)`);
          const roles = await tx
            .select()
            .from(s.roleAssignment)
            .where(
              and(
                eq(s.roleAssignment.userId, p.user.id),
                eq(s.roleAssignment.roleId, baseRoles.superadmin),
              ),
            );
          if (roles.length) throw new AccessError('TRANSFER_REQUIRED');
          await tx
            .update(s.user)
            .set({ deletionRequestedAt: new Date(), disabledAt: new Date() })
            .where(eq(s.user.id, p.user.id));
          await handleUnavailableUser(tx, p.user.id, p.user.id, 'account-deletion-requested');
          await tx.delete(s.session).where(eq(s.session.userId, p.user.id));
          await tx.insert(s.auditEvent).values({
            actorId: p.user.id,
            targetUserId: p.user.id,
            action: 'user.deletion-requested',
            resourceId: p.user.id,
          });
        });
        break;
      }
      default:
        throw new AccessError('NOT_FOUND', 404);
    }
    return Response.json({ ok: true });
  } catch (e) {
    if (e instanceof Error && e.name === 'APIError')
      return Response.json({ code: 'INVALID_CREDENTIALS' }, { status: 400 });
    return failure(e);
  }
};
