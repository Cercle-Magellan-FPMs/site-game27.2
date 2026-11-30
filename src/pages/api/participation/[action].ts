import type { APIRoute } from 'astro';
import { z } from 'zod';
import { requireUser, AccessError } from '../../../server/auth/context';
import { failure } from '../../../server/http';
import { cmsBody } from '../../../server/cms/http';
import { limit } from '../../../server/services/rate-limit';
import * as events from '../../../server/participation/events';
import * as teams from '../../../server/participation/teams';
import * as entries from '../../../server/participation/entries';
import * as read from '../../../server/participation/read';
import * as admin from '../../../server/participation/admin';
import * as lifecycle from '../../../server/participation/lifecycle';
const uuid = z.uuid(),
  person = z.string().min(1).max(100),
  reason = z.string().trim().min(10).max(500),
  page = z.coerce.number().int().min(1).max(100000).default(1);
function fail(e: unknown) {
  const cause = (e as { cause?: { code?: string; constraint?: string } })?.cause;
  if (cause?.code === '23505')
    return Response.json(
      { code: cause.constraint === 'team_active_name' ? 'TEAM_NAME_TAKEN' : 'ALREADY_ENTERED' },
      { status: 409 },
    );
  return failure(e);
}
export const GET: APIRoute = async ({ request, params, url }) => {
  try {
    const p = await requireUser(request.headers);
    const id = () => uuid.parse(url.searchParams.get('id'));
    switch (params.action) {
      case 'state':
        return Response.json(
          await read.participantState(p, page.parse(url.searchParams.get('page') || undefined)),
        );
      case 'team':
        return Response.json(await teams.teamDetail(p, id()));
      case 'entry':
        return Response.json(await entries.entryDetail(p, id()));
      case 'admin-entry':
        return Response.json(await admin.adminEntryDetail(p, id()));
      case 'admin-team':
        return Response.json(await admin.adminTeamDetail(p, id()));
      case 'admin-event':
        return Response.json(await admin.adminEventDetail(p, id()));
      default:
        throw new AccessError('NOT_FOUND', 404);
    }
  } catch (e) {
    return fail(e);
  }
};
export const POST: APIRoute = async ({ request, params }) => {
  try {
    const p = await requireUser(request.headers),
      input = await cmsBody(request);
    await limit('participation:' + p.user.id, 60);
    switch (params.action) {
      case 'event-register': {
        const d = z
          .object({ editionId: uuid, acceptRegulation: z.boolean() })
          .strict()
          .parse(input);
        return Response.json(await events.registerEvent(p, d.editionId, d.acceptRegulation));
      }
      case 'event-cancel':
        await events.cancelEvent(p, z.object({ id: uuid }).strict().parse(input).id);
        break;
      case 'team-create': {
        const d = z.object({ editionId: uuid, name: z.string() }).strict().parse(input);
        return Response.json(await teams.createTeam(p, d.editionId, d.name));
      }
      case 'team-rename': {
        const d = z.object({ id: uuid, name: z.string() }).strict().parse(input);
        await teams.renameTeam(p, d.id, d.name);
        break;
      }
      case 'team-invite': {
        const d = z
          .object({ id: uuid, playerId: person.optional(), email: z.email().optional() })
          .strict()
          .parse(input);
        await teams.invitePlayer(p, d.id, { playerId: d.playerId, email: d.email });
        break;
      }
      case 'invitation-answer': {
        const d = z
          .object({ id: uuid, action: z.enum(['accept', 'decline']) })
          .strict()
          .parse(input);
        await teams.answerInvitation(p, d.id, d.action);
        break;
      }
      case 'invitation-revoke':
        await teams.revokeInvitation(p, z.object({ id: uuid }).strict().parse(input).id);
        break;
      case 'team-transfer': {
        const d = z.object({ id: uuid, userId: person }).strict().parse(input);
        await teams.transferCaptain(p, d.id, d.userId);
        break;
      }
      case 'team-leave': {
        const d = z.object({ id: uuid }).strict().parse(input);
        await teams.leaveTeam(p, d.id);
        break;
      }
      case 'team-exclude': {
        const d = z.object({ id: uuid, userId: person }).strict().parse(input);
        await teams.leaveTeam(p, d.id, d.userId);
        break;
      }
      case 'team-dissolve': {
        const d = z.object({ id: uuid, cancelEntries: z.boolean() }).strict().parse(input);
        await lifecycle.dissolveTeam(p, d.id, d.cancelEntries);
        break;
      }
      case 'entry-create': {
        const d = z.object({ tournamentId: uuid, teamId: uuid.optional() }).strict().parse(input);
        return Response.json(await entries.createEntry(p, d.tournamentId, d.teamId));
      }
      case 'entry-roster': {
        const d = z
          .object({
            id: uuid,
            players: z.unknown(),
            acknowledgePlaceRelease: z.boolean().default(false),
          })
          .strict()
          .parse(input);
        await entries.setRoster(p, d.id, d.players, {
          acknowledgePlaceRelease: d.acknowledgePlaceRelease,
        });
        break;
      }
      case 'entry-confirm': {
        const d = z
          .object({
            id: uuid,
            answers: z.unknown(),
            acceptRegulation: z.boolean(),
            eligibilityConfirmed: z.boolean(),
          })
          .strict()
          .parse(input);
        await entries.confirmPlayer(p, d.id, d.answers, d.acceptRegulation, d.eligibilityConfirmed);
        break;
      }
      case 'entry-collective': {
        const d = z.object({ id: uuid, answers: z.unknown() }).strict().parse(input);
        await entries.collectiveResponse(p, d.id, d.answers);
        break;
      }
      case 'entry-remind':
      case 'admin-remind': {
        await limit('entry-reminder:' + p.user.id, 5, 86400000);
        return Response.json(
          await entries.remindPlayers(
            p,
            z.object({ id: uuid }).strict().parse(input).id,
            params.action === 'admin-remind',
          ),
        );
      }
      case 'entry-submit':
        return Response.json(
          await entries.submitEntry(p, z.object({ id: uuid }).strict().parse(input).id),
        );
      case 'entry-cancel':
        await entries.cancelEntry(p, z.object({ id: uuid }).strict().parse(input).id);
        break;
      case 'entry-withdraw':
        await entries.withdrawPlayer(p, z.object({ id: uuid }).strict().parse(input).id);
        break;
      case 'notification-read':
        await read.markNotificationRead(p, z.object({ id: uuid }).strict().parse(input).id);
        break;
      case 'admin-query': {
        const d = z
          .object({
            editionId: uuid,
            tournamentId: uuid.optional(),
            kind: z.enum(['events', 'entries', 'teams']),
            q: z.string().max(100).default(''),
            state: z.string().max(30).optional(),
            page,
          })
          .strict()
          .parse(input);
        return Response.json(await admin.adminParticipants(p, d.editionId, d));
      }
      case 'admin-team': {
        const d = z
          .object({
            id: uuid,
            action: z.enum(['rename', 'transfer', 'dissolve']),
            name: z.string().max(40).optional(),
            userId: person.optional(),
            reason,
            cancelEntries: z.boolean().optional(),
          })
          .strict()
          .parse(input);
        await admin.adminTeamAction(p, d.id, d.action, d);
        break;
      }
      case 'admin-event': {
        const d = z
          .object({ id: uuid, action: z.enum(['accept', 'reject', 'cancel']), reason })
          .strict()
          .parse(input);
        await events.decideEvent(p, d.id, d.action, d.reason);
        break;
      }
      case 'admin-entry': {
        const d = z
          .object({
            id: uuid,
            action: z.enum(['accept', 'reject', 'cancel', 'disqualify', 'promote']),
            reason,
          })
          .strict()
          .parse(input);
        await entries.decideEntry(p, d.id, d.action, d.reason);
        break;
      }
      case 'admin-roster': {
        const d = z
          .object({
            id: uuid,
            players: z.unknown(),
            reason,
            acknowledgePlaceRelease: z.literal(true),
          })
          .strict()
          .parse(input);
        await entries.setRoster(p, d.id, d.players, {
          administrative: true,
          reason: d.reason,
          acknowledgePlaceRelease: true,
        });
        break;
      }
      case 'admin-form-update': {
        const d = z.object({ id: uuid, versionId: uuid, reason }).strict().parse(input);
        await entries.requestFormUpdate(p, d.id, d.versionId, d.reason);
        break;
      }
      case 'admin-export': {
        const d = z
          .object({
            editionId: uuid,
            tournamentId: uuid.optional(),
            columns: z.unknown(),
            language: z.enum(['fr', 'en']).optional(),
          })
          .strict()
          .parse(input);
        const csv = await admin.exportParticipants(
          p,
          d.editionId,
          d.tournamentId,
          d.columns,
          d.language,
        );
        return new Response(csv, {
          headers: {
            'Content-Type': 'text/csv; charset=utf-8',
            'Content-Disposition': 'attachment; filename="game-participants.csv"',
            'Cache-Control': 'no-store',
          },
        });
      }
      case 'admin-communicate': {
        await limit('participant-message:' + p.user.id, 5, 3600000);
        const d = z.object({ tournamentId: uuid, message: z.unknown() }).strict().parse(input);
        return Response.json(await admin.communicate(p, d.tournamentId, d.message));
      }
      default:
        throw new AccessError('NOT_FOUND', 404);
    }
    return Response.json({ ok: true });
  } catch (e) {
    return fail(e);
  }
};
