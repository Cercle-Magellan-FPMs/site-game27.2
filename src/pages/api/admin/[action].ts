import { profileInput } from '../../../server/services/profile';
import {
  userRecord,
  adminUpdateProfile,
  adminRequestPasswordReset,
} from '../../../server/services/user-record';
import { queryUsers } from '../../../server/services/user-directory';
import type { APIRoute } from 'astro';
import { z } from 'zod';
import { requireUser, AccessError } from '../../../server/auth/context';
import { body, failure } from '../../../server/http';
import {
  mailSettings,
  saveMailSettings,
  testMailSettings,
  activateMailSettings,
} from '../../../server/services/mail-settings';
import { adminState, manageUser } from '../../../server/services/admin';
import {
  assignRole,
  removeRole,
  authorize,
  effectivePermissions,
} from '../../../server/services/permissions';
export const GET: APIRoute = async ({ request, params, url }) => {
  try {
    const p = await requireUser(request.headers);
    const editionId = z
      .uuid()
      .optional()
      .parse(url.searchParams.get('editionId') || undefined);
    if (params.action === 'mail-settings')
      return Response.json(await mailSettings(p, z.uuid().parse(editionId)));
    if (params.action === 'user-record')
      return Response.json(
        await userRecord(p, {
          userId: url.searchParams.get('userId'),
          ...(url.searchParams.get('intent') ? { intent: url.searchParams.get('intent') } : {}),
          ...(editionId ? { editionId } : {}),
          ...(url.searchParams.get('tournamentId')
            ? { tournamentId: url.searchParams.get('tournamentId') }
            : {}),
        }),
      );
    if (params.action === 'state') {
      return Response.json(
        await adminState(
          p,
          editionId,
          url.searchParams.get('q') || '',
          z
            .uuid()
            .optional()
            .parse(url.searchParams.get('roleId') || undefined),
          z
            .enum(['active', 'disabled', 'verified'])
            .optional()
            .parse(url.searchParams.get('status') || undefined),
        ),
      );
    }
    if (params.action === 'effective') {
      await authorize(p, 'users.manage');
      const id = z.uuid().parse(url.searchParams.get('userId'));
      return Response.json(await effectivePermissions(id));
    }
    throw new AccessError('NOT_FOUND', 404);
  } catch (e) {
    return failure(e);
  }
};
export const POST: APIRoute = async ({ request, params }) => {
  try {
    const input = await body(request);
    const p = await requireUser(request.headers);
    switch (params.action) {
      case 'user-password-reset':
        await adminRequestPasswordReset(
          p,
          z.object({ userId: z.uuid() }).strict().parse(input).userId,
          request.headers,
        );
        break;
      case 'user-profile': {
        const { userId, ...profile } = profileInput
          .omit({ discoverable: true })
          .extend({ userId: z.uuid() })
          .strict()
          .parse(input);
        await adminUpdateProfile(p, userId, profile);
        break;
      }
      case 'users-query':
        return Response.json(await queryUsers(p, input));
      case 'mail-settings':
        await saveMailSettings(p, input);
        break;
      case 'mail-activate':
        await activateMailSettings(
          p,
          z.object({ editionId: z.uuid() }).strict().parse(input).editionId,
        );
        break;
      case 'mail-test':
        await testMailSettings(
          p,
          z.object({ editionId: z.uuid() }).strict().parse(input).editionId,
        );
        break;
      case 'query': {
        const d = z
          .object({
            editionId: z.uuid().optional(),
            q: z.string().max(100).default(''),
            page: z.coerce.number().int().min(1).max(100000).default(1),
            roleId: z.uuid().optional(),
            status: z.enum(['active', 'disabled', 'verified']).optional(),
          })
          .strict()
          .parse(input);
        return Response.json(
          await adminState(p, d.editionId, d.q, d.roleId, d.status, { users: d.page }),
        );
      }
      case 'assign-role':
        await assignRole(
          p,
          z
            .object({
              userId: z.uuid(),
              roleId: z.uuid(),
              editionId: z.uuid().optional(),
              tournamentId: z.uuid().optional(),
            })
            .strict()
            .parse(input),
        );
        break;
      case 'remove-role':
        await removeRole(
          p,
          z.object({ assignmentId: z.uuid() }).strict().parse(input).assignmentId,
        );
        break;
      case 'user': {
        const d = z
          .object({
            userId: z.uuid(),
            action: z.enum(['disable', 'enable', 'revoke-sessions', 'reset-mfa']),
          })
          .strict()
          .parse(input);
        await manageUser(p, d.userId, d.action);
        break;
      }
      default:
        throw new AccessError('NOT_FOUND', 404);
    }
    return Response.json({ ok: true });
  } catch (e) {
    return failure(e);
  }
};
