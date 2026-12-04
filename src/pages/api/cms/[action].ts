import type { APIContext, APIRoute } from 'astro';
import { z } from 'zod';
import { requireUser, AccessError } from '../../../server/auth/context';
import { failure } from '../../../server/http';
import { cmsBody } from '../../../server/cms/http';
import { limit } from '../../../server/services/rate-limit';
import * as cms from '../../../server/cms/service';
import * as media from '../../../server/cms/media';
import { kinds } from '../../../server/cms/model';
const uuid = z.uuid(),
  kind = z.enum(kinds),
  page = z.coerce.number().int().min(1).max(100000).default(1);
function fail(e: unknown) {
  const known = [
    'INVALID_DATES',
    'INVALID_ROSTER',
    'FINANCE_REVIEW_REQUIRED',
    'INCOMPLETE_PUBLICATION',
    'SPONSOR_NOT_CONFIRMED',
  ];
  if (e instanceof Error && known.includes(e.message))
    return Response.json({ code: e.message }, { status: 400 });
  return failure(e);
}
export async function getCms({
  request,
  params,
  url,
}: Pick<APIContext, 'request' | 'params' | 'url'>) {
  try {
    const actor = await requireUser(request.headers),
      q = url.searchParams;
    switch (params.action) {
      case 'workspace':
        return Response.json(await cms.accessible(actor));
      case 'list':
        return Response.json(
          await cms.listResources(
            actor,
            uuid.parse(q.get('editionId')),
            kind.optional().parse(q.get('kind') || undefined),
            z
              .string()
              .max(100)
              .parse(q.get('q') || ''),
            page.parse(q.get('page') || undefined),
            z
              .enum(['draft', 'published', 'archived', 'deleted'])
              .optional()
              .parse(q.get('state') || undefined),
            {
              tournamentId: uuid.optional().parse(q.get('tournamentId') || undefined),
              keys: q.get('keys')
                ? z
                    .array(z.string().regex(/^[a-z0-9-]+$/))
                    .max(20)
                    .parse(q.get('keys')!.split(','))
                : undefined,
            },
          ),
        );
      case 'resource':
        return Response.json(await cms.resource(actor, uuid.parse(q.get('id'))));
      case 'forms':
        return Response.json(await cms.getForms(actor, uuid.parse(q.get('tournamentId'))));
      case 'media':
        return Response.json(
          await media.listMedia(
            actor,
            uuid.parse(q.get('editionId')),
            uuid.optional().parse(q.get('tournamentId') || undefined),
            page.parse(q.get('page') || undefined),
            z
              .string()
              .max(100)
              .parse(q.get('q') || ''),
            z
              .enum(['poster', 'logo', 'photo', 'illustration', 'document', 'rules', 'proof'])
              .optional()
              .parse(q.get('category') || undefined),
            z
              .enum(['public', 'private'])
              .optional()
              .parse(q.get('visibility') || undefined),
          ),
        );
      default:
        throw new AccessError('NOT_FOUND', 404);
    }
  } catch (e) {
    return fail(e);
  }
}
export const GET: APIRoute = getCms;
export const POST: APIRoute = async ({ request, params }) => {
  try {
    const actor = await requireUser(request.headers),
      input = await cmsBody(request);
    await limit('cms:' + actor.user.id, 60);
    switch (params.action) {
      case 'create':
        return Response.json(
          await cms.createResource(
            actor,
            z
              .object({
                kind,
                editionId: uuid.optional(),
                tournamentId: uuid.optional(),
                key: z
                  .string()
                  .regex(/^[a-z0-9-]+$/)
                  .max(100)
                  .optional(),
                data: z.unknown(),
              })
              .strict()
              .parse(input),
          ),
        );
      case 'save': {
        const d = z
          .object({
            id: uuid,
            revision: z.number().int().min(1),
            data: z.unknown(),
            order: z.number().int().min(0).max(10000).optional(),
          })
          .strict()
          .parse(input);
        return Response.json(await cms.saveResource(actor, d.id, d.data, d.revision, d.order));
      }
      case 'transition': {
        const d = z
          .object({
            id: uuid,
            revision: z.number().int().min(1),
            action: z.enum(['publish', 'withdraw', 'archive', 'delete', 'review', 'restore']),
          })
          .strict()
          .parse(input);
        return Response.json(await cms.transition(actor, d.id, d.action, d.revision));
      }
      case 'feature':
        await cms.featureEdition(actor, z.object({ id: uuid }).strict().parse(input).id);
        break;
      case 'duplicate': {
        const d = z
          .object({
            sourceId: uuid,
            name: z.string().min(1).max(150),
            slug: z
              .string()
              .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/)
              .max(100),
            year: z.number().int().min(1990).max(2200),
            include: z
              .array(
                z.enum([
                  'general',
                  'identity',
                  'tournaments',
                  'forms',
                  'rules',
                  'practical',
                  'faq',
                  'schedule',
                  'catering',
                ]),
              )
              .max(9),
          })
          .strict()
          .parse(input);
        return Response.json(await cms.duplicateEdition(actor, d.sourceId, d));
      }
      case 'form-save': {
        const d = z
          .object({ tournamentId: uuid, definition: z.unknown(), publish: z.boolean() })
          .strict()
          .parse(input);
        return Response.json(await cms.saveForm(actor, d.tournamentId, d.definition, d.publish));
      }
      case 'media-publish': {
        const d = z
          .object({
            id: uuid,
            alt: z.unknown(),
            public: z.boolean(),
            rightsReference: z.string().max(1000),
            proofId: uuid.nullable().optional(),
          })
          .strict()
          .parse(input);
        return Response.json(await media.publishMedia(actor, d.id, d));
      }
      case 'media-delete':
        await media.deleteMedia(actor, z.object({ id: uuid }).strict().parse(input).id);
        break;
      default:
        throw new AccessError('NOT_FOUND', 404);
    }
    return Response.json({ ok: true });
  } catch (e) {
    return fail(e);
  }
};
