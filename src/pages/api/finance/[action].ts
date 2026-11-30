import type { APIRoute } from 'astro';
import { z } from 'zod';
import { requireUser, AccessError } from '../../../server/auth/context';
import { failure } from '../../../server/http';
import { cmsBody } from '../../../server/cms/http';
import { limit } from '../../../server/services/rate-limit';
import * as finance from '../../../server/finance/service';
import * as read from '../../../server/finance/read';
import * as ticket from '../../../server/finance/ticketing';
import { money, signedMoney, reason } from '../../../server/finance/model';
const uuid = z.uuid(),
  person = z.string().min(1).max(100),
  key = z.uuid(),
  editionId = z.uuid();
function json(data: unknown) {
  return Response.json(data, { headers: { 'Cache-Control': 'private, no-store' } });
}
export const GET: APIRoute = async ({ request, params, url }) => {
  try {
    const p = await requireUser(request.headers);
    switch (params.action) {
      case 'status':
        return json({
          payments: finance.gate('PAYMENTS'),
          tickets: finance.gate('TICKETING'),
          checkin: finance.gate('CHECK_IN'),
        });
      case 'mine':
        return json(await read.myFinances(p));
      case 'order':
        return json(await read.orderDetail(p, uuid.parse(url.searchParams.get('id'))));
      case 'configuration': {
        const id = editionId.parse(url.searchParams.get('editionId'));
        await finance.financePermit(p, 'finance.configure', id);
        return json(await finance.configuration((await import('../../../server/db')).getDb(), id));
      }
      default:
        throw new AccessError('NOT_FOUND', 404);
    }
  } catch (e) {
    const code = (e as any)?.cause?.code || (e as any)?.code;
    return code === '23505' ? jsonFailure() : failure(e);
  }
};
export const POST: APIRoute = async ({ request, params }) => {
  try {
    const p = await requireUser(request.headers),
      body = await cmsBody(request);
    await limit('finance:' + p.user.id, 60);
    let result: unknown = { ok: true };
    switch (params.action) {
      case 'configure': {
        const d = z
          .object({
            editionId,
            data: z.unknown(),
            revision: z.number().int().min(0),
            confirmBankChange: z.boolean(),
          })
          .strict()
          .parse(body);
        result = await finance.saveConfiguration(
          p,
          d.editionId,
          d.data,
          d.revision,
          d.confirmBankChange,
        );
        break;
      }
      case 'list': {
        const d = z
          .object({
            editionId,
            q: z.string().max(100).optional(),
            state: z.string().max(40).optional(),
            tournamentId: uuid.optional(),
            method: z.enum(['bank', 'cash', 'correction']).optional(),
            page: z.number().int().min(1).max(10000).default(1),
          })
          .strict()
          .parse(body);
        result = await read.financialList(p, d.editionId, d);
        break;
      }
      case 'refresh': {
        const d = z.object({ editionId }).strict().parse(body);
        await finance.refreshFinances(p, d.editionId);
        break;
      }
      case 'receive': {
        const d = z
          .object({
            editionId,
            amountCents: money.min(1),
            method: z.enum(['bank', 'cash']),
            reference: z.string().trim().min(1).max(140),
            receivedAt: z.iso.datetime(),
            idempotencyKey: key,
            reason,
          })
          .strict()
          .parse(body);
        const { editionId: id, ...input } = d;
        result = await finance.receivePayment(p, id, input);
        break;
      }
      case 'allocate': {
        const d = z
          .object({
            editionId,
            transactionId: uuid,
            orderId: uuid,
            amountCents: money.min(1),
            idempotencyKey: key,
          })
          .strict()
          .parse(body);
        result = await finance.allocatePayment(p, d.editionId, d);
        break;
      }
      case 'adjust': {
        const d = z
          .object({
            editionId,
            orderId: uuid,
            amountCents: signedMoney,
            kind: z.enum(['discount', 'waiver', 'correction']),
            reason,
            idempotencyKey: key,
          })
          .strict()
          .parse(body);
        const { editionId: id, ...input } = d;
        result = await finance.adjustOrder(p, id, input);
        break;
      }
      case 'refund-request': {
        const d = z
          .object({
            editionId,
            orderId: uuid,
            amountCents: money.min(1),
            reason,
            idempotencyKey: key,
          })
          .strict()
          .parse(body);
        result = await finance.requestRefund(p, d.editionId, d);
        break;
      }
      case 'refund-decision': {
        const d = z
          .object({
            editionId,
            id: uuid,
            action: z.enum(['approve', 'reject', 'execute']),
            reason,
            idempotencyKey: key,
          })
          .strict()
          .parse(body);
        result = await finance.decideRefund(p, d.editionId, d);
        break;
      }
      case 'reverse': {
        const d = z
          .object({ editionId, id: uuid, reason, idempotencyKey: key })
          .strict()
          .parse(body);
        result = await finance.reversePayment(p, d.editionId, d.id, d.reason, d.idempotencyKey);
        break;
      }
      case 'issue': {
        const d = z
          .object({
            editionId,
            userId: person.optional(),
            replace: z.boolean().default(false),
            reason: z.string().max(500).default('Participant requested their admission ticket'),
          })
          .strict()
          .parse(body);
        result = await ticket.issueTicket(p, d.editionId, d.userId, d.replace, d.reason);
        break;
      }
      case 'revoke': {
        const d = z.object({ editionId, id: uuid, reason }).strict().parse(body);
        await ticket.revokeTicket(p, d.editionId, d.id, d.reason);
        break;
      }
      case 'inspect': {
        const d = z
          .object({ editionId, ticket: z.string().min(1).max(150) })
          .strict()
          .parse(body);
        result = await ticket.inspectTicket(p, d.editionId, d.ticket);
        break;
      }
      case 'check-in': {
        const d = z
          .object({
            editionId,
            ticket: z.string().min(1).max(150),
            action: z.enum(['arrive', 'exit', 'undo']),
            method: z.enum(['qr', 'reference', 'search', 'correction']),
            reason: z.string().max(500).default(''),
            idempotencyKey: key,
          })
          .strict()
          .parse(body);
        result = await ticket.checkIn(p, d.editionId, d);
        break;
      }
      case 'search': {
        const d = z
          .object({
            editionId,
            q: z.string().max(100),
            page: z.number().int().min(1).max(10000).default(1),
          })
          .strict()
          .parse(body);
        await limit('admission-search:' + p.user.id, 30);
        result = await read.searchAdmission(p, d.editionId, d.q, d.page);
        break;
      }
      case 'statistics': {
        const d = z.object({ editionId, tournamentId: uuid.optional() }).strict().parse(body);
        result = await read.operationalStats(p, d.editionId, d.tournamentId);
        break;
      }
      case 'export': {
        const d = z
          .object({
            editionId,
            columns: z.array(z.string()).max(10),
            q: z.string().max(100).optional(),
            state: z.string().max(40).optional(),
            method: z.string().max(20).optional(),
            tournamentId: uuid.optional(),
            language: z.enum(['fr', 'en']),
          })
          .strict()
          .parse(body);
        return new Response(await read.exportFinance(p, d.editionId, d.columns, d, d.language), {
          headers: {
            'Content-Type': 'text/csv;charset=utf-8',
            'Cache-Control': 'private, no-store',
            'Content-Disposition': 'attachment; filename="game-finance.csv"',
          },
        });
      }
      case 'exception': {
        const d = z
          .object({ editionId, id: uuid, state: z.enum(['none', 'review', 'dispute']), reason })
          .strict()
          .parse(body);
        await finance.markFinancialException(p, d.editionId, d.id, d.state, d.reason);
        break;
      }
      case 'operations-export': {
        const d = z
          .object({
            editionId,
            tournamentId: uuid.optional(),
            columns: z.array(z.string()).max(6),
            language: z.enum(['fr', 'en']),
          })
          .strict()
          .parse(body);
        return new Response(
          await read.exportOperations(p, d.editionId, d.tournamentId, d.columns, d.language),
          {
            headers: {
              'Content-Type': 'text/csv;charset=utf-8',
              'Cache-Control': 'private, no-store',
              'Content-Disposition': 'attachment; filename=game-attendance.csv',
            },
          },
        );
      }
      case 'remind': {
        const d = z.object({ editionId, id: uuid }).strict().parse(body);
        await limit('financial-reminders:' + p.user.id, 10, 86400000);
        await read.remindPayment(p, d.editionId, d.id);
        break;
      }
      default:
        throw new AccessError('NOT_FOUND', 404);
    }
    return json(result);
  } catch (e) {
    const code = (e as any)?.cause?.code || (e as any)?.code;
    return code === '23505' ? jsonFailure() : failure(e);
  }
};

function jsonFailure() {
  return Response.json(
    { code: 'DUPLICATE_FINANCIAL_RECORD' },
    { status: 409, headers: { 'Cache-Control': 'no-store' } },
  );
}
