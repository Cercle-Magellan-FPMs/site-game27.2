import type { APIRoute } from 'astro';
import { z } from 'zod';
import { requireUser, AccessError } from '../../../server/auth/context';
import { failure } from '../../../server/http';
import { cmsBody } from '../../../server/cms/http';
import * as catalogue from '../../../server/catering/catalogue';
import * as reservations from '../../../server/catering/reservations';
import * as read from '../../../server/catering/read';
const json = (value: unknown) =>
  Response.json(value, { headers: { 'Cache-Control': 'private, no-store' } });
function failed(error: unknown) {
  if (
    error instanceof Error &&
    /^(FOOD_|INVALID_FOOD_)/.test(error.message) &&
    !(error instanceof AccessError)
  )
    return Response.json(
      { code: error.message },
      { status: 400, headers: { 'Cache-Control': 'private, no-store' } },
    );
  const result = failure(error);
  result.headers.set('Cache-Control', 'private, no-store');
  return result;
}
export const GET: APIRoute = async ({ request, params, url }) => {
  try {
    const editionId = z.uuid().parse(url.searchParams.get('editionId'));
    if (params.action === 'menu') return json(await catalogue.publicFoodMenu(editionId));
    const actor = await requireUser(request.headers);
    if (params.action === 'configuration')
      return json(await catalogue.foodConfiguration(actor, editionId));
    if (params.action === 'catalogue') return json(await catalogue.foodCatalogue(actor, editionId));
    if (params.action === 'orders') return json(await reservations.ownFoodOrders(actor, editionId));
    throw new AccessError('NOT_FOUND', 404);
  } catch (error) {
    return failed(error);
  }
};
export const POST: APIRoute = async ({ request, params }) => {
  try {
    const actor = await requireUser(request.headers),
      body = await cmsBody(request);
    const actions: Record<
      string,
      (actor: Parameters<typeof reservations.reserveFood>[0], body: unknown) => Promise<unknown>
    > = {
      configuration: catalogue.saveFoodConfiguration,
      category: catalogue.saveFoodCategory,
      product: catalogue.saveFoodProduct,
      slot: catalogue.saveFoodSlot,
      reserve: reservations.reserveFood,
      draft: (a, b) => reservations.reserveFood(a, b, true),
      modify: reservations.modifyFood,
      cancel: reservations.cancelFood,
      kitchen: read.kitchenOrders,
      totals: read.kitchenTotals,
      command: reservations.kitchenCommand,
    };
    if (params.action === 'export') {
      const d = z
        .object({ filters: z.unknown(), language: z.enum(['fr', 'en']) })
        .strict()
        .parse(body);
      return new Response(await read.exportKitchen(actor, d.filters, d.language), {
        headers: {
          'Content-Type': 'text/csv; charset=utf-8',
          'Content-Disposition': 'attachment; filename="game-catering.csv"',
          'Cache-Control': 'private, no-store',
        },
      });
    }
    const action = actions[params.action || ''];
    if (!action) throw new AccessError('NOT_FOUND', 404);
    return json(await action(actor, body));
  } catch (error) {
    return failed(error);
  }
};
