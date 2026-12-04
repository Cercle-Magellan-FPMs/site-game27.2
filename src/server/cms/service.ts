import {
  guardCmsMutation,
  notifyCmsChange,
  participationImpact,
} from '../participation/cms-guards';
import { and, eq, or, isNull, isNotNull, sql, desc, inArray } from 'drizzle-orm';
import { randomUUID } from 'node:crypto';
import { getDb } from '../db';
import * as s from '../db/schema';
import { authorize, effectivePermissions, ensureTournamentRole } from '../services/permissions';
import { AccessError, requireRecent, type Principal } from '../auth/context';
import { baseRoles } from '../db/resource-ids';
import {
  parseContent,
  validateConsistency,
  missingTranslations,
  formSchema,
  type Kind,
} from './model';
export type Tx = Parameters<Parameters<ReturnType<typeof getDb>['transaction']>[0]>[0];
export const ZERO = '00000000-0000-0000-0000-000000000000';
export const creatorRole = '27000000-0000-4000-8000-000000000024';
export const cmsPermissions = [
  'registration.manage',
  'registration.export',
  'entry.manage',
  'entry.export',
  'participant.communicate',
  'edition.read',
  'edition.manage',
  'edition.finance',
  'edition.create',
  'site.manage',
  'tournament.manage',
  'content.manage',
  'content.publish',
  'media.manage',
  'media.publish',
  'form.manage',
];
export const tournamentPermissions = [
  'admin.read',
  'tournament.read',
  'tournament.manage',
  'content.manage',
  'content.publish',
  'media.manage',
  'media.publish',
  'form.manage',
];
export async function audit(
  tx: Tx,
  actor: Principal,
  action: string,
  resourceId: string,
  editionId?: string,
  tournamentId?: string | null,
) {
  await tx
    .insert(s.auditEvent)
    .values({ actorId: actor.user.id, action, resourceId, editionId, tournamentId });
}
export async function permitResource(
  actor: Principal,
  row: Pick<typeof s.cmsResource.$inferSelect, 'kind' | 'editionId' | 'tournamentId'>,
  mutation = false,
) {
  if (mutation) requireRecent(actor);
  await authorize(
    actor,
    row.kind === 'edition'
      ? 'edition.manage'
      : row.kind === 'tournament'
        ? 'tournament.manage'
        : 'content.manage',
    { editionId: row.editionId, tournamentId: row.tournamentId || undefined },
  );
}
export async function resource(actor: Principal, id: string, includeDeleted = false) {
  const [row] = await getDb()
    .select()
    .from(s.cmsResource)
    .where(
      and(eq(s.cmsResource.id, id), includeDeleted ? undefined : isNull(s.cmsResource.deletedAt)),
    );
  if (!row) throw new AccessError('NOT_FOUND', 404);
  await permitResource(actor, row);
  return {
    ...row,
    missing: missingTranslations(row.draft),
    impact: await participationImpact(getDb(), row.id, row.kind),
  };
}
export async function accessible(actor: Principal) {
  const rights = await effectivePermissions(actor.user.id);
  const global = rights.some((r) => r.scope === 'platform' && r.permission === 'edition.manage');
  const ids = [...new Set(rights.filter((r) => r.editionId).map((r) => r.editionId!))];
  await authorize(
    actor,
    'admin.read',
    global
      ? {}
      : {
          editionId: ids[0],
          tournamentId: rights.find((r) => r.tournamentId)?.tournamentId || undefined,
        },
  );
  const editions = await getDb()
    .select({
      id: s.edition.id,
      name: s.edition.name,
      slug: s.edition.slug,
      timezone: s.edition.timezone,
    })
    .from(s.edition)
    .innerJoin(
      s.cmsResource,
      and(
        eq(s.cmsResource.id, s.edition.id),
        eq(s.cmsResource.kind, 'edition'),
        isNull(s.cmsResource.deletedAt),
      ),
    )
    .where(global ? undefined : inArray(s.edition.id, ids));
  const managed = rights
    .filter((r) => r.scope === 'edition' && r.permission === 'edition.manage')
    .map((r) => r.editionId!);
  const assigned = rights
    .filter((r) => r.scope === 'tournament' && r.permission === 'tournament.manage')
    .map((r) => r.tournamentId!);
  const tournaments = await getDb()
    .select({ id: s.tournament.id, name: s.tournament.name, editionId: s.tournament.editionId })
    .from(s.tournament)
    .innerJoin(
      s.cmsResource,
      and(eq(s.cmsResource.id, s.tournament.id), isNull(s.cmsResource.deletedAt)),
    )
    .where(
      global
        ? undefined
        : or(inArray(s.tournament.editionId, managed), inArray(s.tournament.id, assigned)),
    );
  return {
    tournaments,
    editions,
    global,
    canCreate: rights.some((r) => r.permission === 'edition.create' && r.scope === 'platform'),
    rights: rights.map((r) => ({
      permission: r.permission,
      scope: r.scope,
      editionId: r.editionId,
      tournamentId: r.tournamentId,
    })),
    compatibilityTournaments: (
      await getDb()
        .select({
          id: s.cmsResource.id,
          editionId: s.cmsResource.editionId,
          published: s.cmsResource.published,
        })
        .from(s.cmsResource)
        .where(
          and(
            eq(s.cmsResource.kind, 'tournament'),
            eq(s.cmsResource.state, 'published'),
            isNull(s.cmsResource.deletedAt),
            inArray(
              s.cmsResource.editionId,
              editions.map((e) => e.id),
            ),
          ),
        )
    )
      .filter((t) => t.published?.visible && t.published?.confirmed)
      .map((t) => ({ id: t.id, editionId: t.editionId, name: t.published!.name })),
    settings: await getDb()
      .select({ featuredEditionId: s.siteSettings.featuredEditionId })
      .from(s.siteSettings),
  };
}
export async function listResources(
  actor: Principal,
  editionId: string,
  kind?: Kind,
  search = '',
  page = 1,
  state?: string,
  filters?: { tournamentId?: string; keys?: string[] },
) {
  const rights = await effectivePermissions(actor.user.id);
  const all =
    rights.some((r) => r.scope === 'platform' && r.permission === 'edition.manage') ||
    rights.some(
      (r) =>
        r.scope === 'edition' && r.editionId === editionId && r.permission === 'edition.manage',
    );
  const scopeTournaments = rights
    .filter(
      (r) =>
        r.editionId === editionId &&
        r.scope === 'tournament' &&
        r.permission === 'tournament.manage',
    )
    .map((r) => r.tournamentId!);
  await authorize(actor, all ? 'edition.read' : 'tournament.read', {
    editionId,
    tournamentId: scopeTournaments[0],
  });
  const filter = [
    eq(s.cmsResource.editionId, editionId),
    state === 'deleted' ? isNotNull(s.cmsResource.deletedAt) : isNull(s.cmsResource.deletedAt),
  ];
  if (kind) filter.push(eq(s.cmsResource.kind, kind));
  if (!all) filter.push(inArray(s.cmsResource.tournamentId, scopeTournaments));
  if (state && state !== 'deleted') filter.push(eq(s.cmsResource.state, state));
  if (filters?.tournamentId) filter.push(eq(s.cmsResource.tournamentId, filters.tournamentId));
  if (filters?.keys?.length) filter.push(inArray(s.cmsResource.key, filters.keys));
  if (search)
    filter.push(
      sql`lower(${s.cmsResource.draft}::text) like ${'%' + search.toLowerCase().replace(/[\\%_]/g, '\\$&') + '%'}`,
    );
  const [{ count }] = await getDb()
    .select({ count: sql<number>`count(*)::int` })
    .from(s.cmsResource)
    .where(and(...filter));
  const rows = await getDb()
    .select()
    .from(s.cmsResource)
    .where(and(...filter))
    .orderBy(s.cmsResource.order, s.cmsResource.key)
    .limit(20)
    .offset((page - 1) * 20);
  return {
    rows: rows.map((r) => ({ ...r, missing: missingTranslations(r.draft) })),
    total: count,
    page,
  };
}
async function reserveRoute(
  tx: Tx,
  row: typeof s.cmsResource.$inferSelect,
  data: Record<string, unknown>,
) {
  if (!['edition', 'tournament'].includes(row.kind)) return;
  const scopeId = row.kind === 'edition' ? ZERO : row.editionId;
  const existing = await tx
    .select()
    .from(s.cmsRoute)
    .where(
      and(
        eq(s.cmsRoute.kind, row.kind),
        eq(s.cmsRoute.scopeId, scopeId),
        eq(s.cmsRoute.slug, String(data.slug)),
      ),
    );
  if (existing.length && existing[0].resourceId !== row.id)
    throw new AccessError('SLUG_TAKEN', 409);
  await tx
    .insert(s.cmsRoute)
    .values({ kind: row.kind, scopeId, slug: String(data.slug), resourceId: row.id })
    .onConflictDoNothing();
}
export async function syncReferences(
  tx: Tx,
  row: typeof s.cmsResource.$inferSelect,
  draft: unknown,
  published: unknown,
) {
  const refs = new Set<string>();
  const scan = (v: unknown) => {
    if (typeof v === 'string') {
      const m = v.match(/^\/media\/([0-9a-f-]{36})/);
      if (m) refs.add(m[1]);
    } else if (Array.isArray(v)) v.forEach(scan);
    else if (v && typeof v === 'object')
      for (const [k, x] of Object.entries(v)) {
        if (k === 'mediaIds' && Array.isArray(x)) x.forEach((id) => refs.add(String(id)));
        else scan(x);
      }
  };
  scan(draft);
  scan(published);
  await tx.delete(s.mediaReference).where(eq(s.mediaReference.resourceId, row.id));
  for (const id of refs) {
    const [m] = await tx.select().from(s.mediaAsset).where(eq(s.mediaAsset.id, id));
    if (
      !m ||
      m.editionId !== row.editionId ||
      (row.tournamentId && m.tournamentId !== row.tournamentId && m.tournamentId !== null)
    )
      throw new AccessError('INVALID_MEDIA', 400);
    await tx.insert(s.mediaReference).values({ resourceId: row.id, mediaId: id });
  }
}
export async function createResource(
  actor: Principal,
  input: { kind: Kind; editionId?: string; tournamentId?: string; key?: string; data: unknown },
) {
  requireRecent(actor);
  const data = parseContent(input.kind, input.data);
  validateConsistency(input.kind, data);
  if (input.kind === 'edition') await authorize(actor, 'edition.create');
  else
    await authorize(actor, input.kind === 'tournament' ? 'edition.manage' : 'content.manage', {
      editionId: input.editionId,
      tournamentId: input.tournamentId,
    });
  if (input.kind !== 'edition' && !input.editionId) throw new AccessError('INVALID_SCOPE', 400);
  if (input.tournamentId) {
    const [t] = await getDb()
      .select()
      .from(s.tournament)
      .where(
        and(eq(s.tournament.id, input.tournamentId), eq(s.tournament.editionId, input.editionId!)),
      );
    if (!t) throw new AccessError('INVALID_SCOPE', 400);
  }
  if (input.tournamentId && !['schedule', 'announcement', 'result'].includes(input.kind))
    throw new AccessError('INVALID_SCOPE', 400);
  return getDb().transaction(async (tx) => {
    const id = randomUUID(),
      editionId = input.kind === 'edition' ? id : input.editionId!,
      tournamentId = input.kind === 'tournament' ? id : input.tournamentId;
    if (input.kind === 'edition') {
      const d = data as any;
      if (!d.start || !d.end) throw new AccessError('INVALID_DATES', 400);
      await tx.insert(s.edition).values({
        id,
        legacyId: id,
        slug: d.slug,
        name: d.name,
        year: d.year,
        startsAt: new Date(d.start),
        endsAt: new Date(d.end),
        timezone: d.timezone,
        venue: d.venue,
        address: d.address,
        status: 'draft',
      });
      await tx
        .insert(s.roleAssignment)
        .values({ userId: actor.user.id, roleId: baseRoles.comitee, scope: 'edition', editionId });
      await audit(tx, actor, 'permission.granted', id, editionId);
    }
    if (input.kind === 'tournament') {
      const d = data as any;
      await tx.insert(s.tournament).values({
        id,
        legacyId: id,
        editionId,
        slug: d.slug,
        name: d.name,
        confirmed: d.confirmed,
        maxEntries: d.maxEntries,
      });
      await ensureTournamentRole(id, tx);
    }
    const [row] = await tx
      .insert(s.cmsResource)
      .values({
        id,
        editionId,
        tournamentId,
        kind: input.kind,
        key: ['edition', 'tournament'].includes(input.kind) ? id : input.key || id,
        draft: data,
      })
      .returning();
    await syncReferences(tx, row, data, null);
    await audit(tx, actor, `${input.kind}.created`, id, editionId, tournamentId);
    return row;
  });
}
export async function saveResource(
  actor: Principal,
  id: string,
  input: unknown,
  revision: number,
  order?: number,
) {
  const row = await resource(actor, id);
  await permitResource(actor, row, true);
  const data = parseContent(row.kind as Kind, input);
  validateConsistency(row.kind as Kind, data);
  if (row.kind === 'edition') {
    const a = row.draft as any,
      b = data as any;
    if (
      [
        'priceCents',
        'currency',
        'visitorConditions',
        'participationConditions',
        'minorsConditions',
        'cancellation',
      ].some((k) => JSON.stringify(a[k]) !== JSON.stringify(b[k]))
    )
      await authorize(actor, 'edition.finance', { editionId: row.editionId });
  }
  if (row.kind === 'edition' && row.draft.currency !== data.currency) {
    const [order] = await getDb()
      .select({ id: s.financialOrder.id })
      .from(s.financialOrder)
      .where(eq(s.financialOrder.editionId, row.editionId))
      .limit(1);
    if (order) throw new AccessError('CURRENCY_FROZEN', 409);
  }
  if (row.kind === 'tournament') {
    const changed = [
      'proposedFeeCents',
      'feeMode',
      'substituteFeeCents',
      'freeAdmissionIncluded',
      'paymentTerms',
    ].some((k) =>
      k === 'paymentTerms'
        ? ['fr', 'en'].some(
            (lang) =>
              ((row.draft.paymentTerms as any)?.[lang] || '') !==
              ((data.paymentTerms as any)?.[lang] || ''),
          )
        : (row.draft[k] ??
            (k === 'feeMode' ? 'player' : k === 'freeAdmissionIncluded' ? false : null)) !==
          data[k],
    );
    // A proposal always clears approval; only a separate, unchanged proposal may be approved.
    if (changed) {
      if (data.feeApproved && !row.draft.feeApproved)
        await authorize(actor, 'edition.finance', { editionId: row.editionId });
      data.feeApproved = false;
    } else if (data.feeApproved && !row.draft.feeApproved)
      await authorize(actor, 'edition.finance', { editionId: row.editionId });
    if (data.registrationEnabled !== (row.draft.registrationEnabled ?? false))
      await authorize(actor, 'edition.manage', { editionId: row.editionId });
    if (changed) data.feeApproved = false;
  }
  return getDb().transaction(async (tx) => {
    await guardCmsMutation(tx, row, data);
    const [updated] = await tx
      .update(s.cmsResource)
      .set({
        draft: data,
        revision: sql`${s.cmsResource.revision}+1`,
        updatedAt: new Date(),
        ...(order !== undefined ? { order } : {}),
      })
      .where(and(eq(s.cmsResource.id, id), eq(s.cmsResource.revision, revision)))
      .returning();
    if (!updated) throw new AccessError('CONFLICT', 409);
    await syncReferences(tx, updated, data, row.published);
    await audit(
      tx,
      actor,
      row.kind === 'edition' && row.draft.priceCents !== data.priceCents
        ? 'edition.price-changed'
        : `${row.kind}.updated`,
      id,
      row.editionId,
      row.tournamentId,
    );
    return updated;
  });
}
export async function transition(
  actor: Principal,
  id: string,
  action: 'publish' | 'withdraw' | 'archive' | 'delete' | 'review' | 'restore',
  revision: number,
) {
  const row = await resource(actor, id, action === 'restore');
  if (row.revision !== revision) throw new AccessError('CONFLICT', 409);
  if (row.kind === 'edition' && action === 'delete')
    throw new AccessError('ARCHIVE_EDITION_INSTEAD', 400);
  await permitResource(actor, row, true);
  if (action === 'publish') {
    await authorize(actor, 'content.publish', {
      editionId: row.editionId,
      tournamentId: row.tournamentId || undefined,
    });
    if (row.review.length) throw new AccessError('REVIEW_REQUIRED', 400);
    validateConsistency(row.kind as Kind, row.draft, true);
  }
  if (action === 'archive' && row.kind !== 'edition') throw new AccessError('INVALID_INPUT', 400);
  return getDb().transaction(async (tx) => {
    await guardCmsMutation(tx, row, row.draft);
    const [locked] = await tx
      .select()
      .from(s.cmsResource)
      .where(eq(s.cmsResource.id, id))
      .for('update');
    if (!locked || locked.revision !== revision) throw new AccessError('CONFLICT', 409);
    if (action === 'publish') {
      const refs = await tx
        .select({ media: s.mediaAsset })
        .from(s.mediaReference)
        .innerJoin(s.mediaAsset, eq(s.mediaReference.mediaId, s.mediaAsset.id))
        .where(eq(s.mediaReference.resourceId, id));
      for (const { media } of refs)
        if (!media.public || !media.approved) throw new AccessError('MEDIA_NOT_PUBLISHED', 400);
      if (row.kind === 'sponsor' && row.draft.tierId) {
        const [tier] = await tx
          .select()
          .from(s.cmsResource)
          .where(
            and(
              eq(s.cmsResource.id, String(row.draft.tierId)),
              eq(s.cmsResource.editionId, row.editionId),
              eq(s.cmsResource.kind, 'sponsor-tier'),
              eq(s.cmsResource.state, 'published'),
              isNull(s.cmsResource.deletedAt),
            ),
          );
        if (!tier) throw new AccessError('INVALID_SCOPE', 400);
      }
      await reserveRoute(tx, row, row.draft);
      if (row.kind === 'edition') {
        const d = row.draft as any;
        await tx
          .update(s.edition)
          .set({
            slug: d.slug,
            name: d.name,
            year: d.year,
            startsAt: new Date(d.start),
            endsAt: new Date(d.end),
            timezone: d.timezone,
            venue: d.venue,
            address: d.address,
            status: 'published',
          })
          .where(eq(s.edition.id, id));
      }
      if (row.kind === 'tournament') {
        const d = row.draft as any;
        await tx
          .update(s.tournament)
          .set({ slug: d.slug, name: d.name, confirmed: d.confirmed, maxEntries: d.maxEntries })
          .where(eq(s.tournament.id, id));
      }
    }
    if (row.kind === 'edition' && action === 'archive')
      await tx.update(s.edition).set({ status: 'archived' }).where(eq(s.edition.id, id));
    const [updated] = await tx
      .update(s.cmsResource)
      .set({
        ...(action === 'restore'
          ? { deletedAt: null, state: 'draft' }
          : action === 'publish'
            ? { published: row.draft, publishedRevision: row.revision, state: 'published' }
            : action === 'review'
              ? { review: [] }
              : action === 'delete'
                ? { deletedAt: new Date(), state: 'draft' }
                : { state: action === 'archive' ? 'archived' : 'draft' }),
        revision: sql`${s.cmsResource.revision}+1`,
        updatedAt: new Date(),
      })
      .where(eq(s.cmsResource.id, id))
      .returning();
    if (['publish', 'withdraw', 'archive', 'delete'].includes(action))
      await notifyCmsChange(tx, row, action);
    if (action === 'restore') await syncReferences(tx, updated, updated.draft, updated.published);
    if (action === 'delete')
      await tx.delete(s.mediaReference).where(eq(s.mediaReference.resourceId, id));
    await audit(tx, actor, `${row.kind}.${action}`, id, row.editionId, row.tournamentId);
    return updated;
  });
}
export async function featureEdition(actor: Principal, id: string) {
  requireRecent(actor);
  await authorize(actor, 'site.manage', { editionId: id });
  const row = await resource(actor, id);
  if (row.kind !== 'edition' || !['published', 'archived'].includes(row.state))
    throw new AccessError('NOT_PUBLISHED', 400);
  await getDb().transaction(async (tx) => {
    await tx.update(s.siteSettings).set({ featuredEditionId: id }).where(eq(s.siteSettings.id, 1));
    await audit(tx, actor, 'edition.featured', id, id);
  });
}
export async function duplicateEdition(
  actor: Principal,
  sourceId: string,
  options: { name: string; slug: string; year: number; include: string[] },
) {
  requireRecent(actor);
  await authorize(actor, 'edition.create');
  const source = await resource(actor, sourceId);
  if (source.kind !== 'edition') throw new AccessError('INVALID_SCOPE', 400);
  await authorize(actor, 'edition.manage', { editionId: sourceId });
  const { localStorage } = await import('./storage');
  const createdKeys: string[] = [];
  try {
    return await getDb().transaction(async (tx) => {
      const id = randomUUID(),
        [base] = await tx.select().from(s.edition).where(eq(s.edition.id, sourceId));
      await tx.insert(s.edition).values({
        ...base,
        id,
        legacyId: id,
        slug: options.slug,
        name: options.name,
        year: options.year,
        status: 'draft',
      });
      const mediaMap = new Map<string, string>();
      async function cloneData(value: any, targetTournament?: string): Promise<any> {
        if (typeof value === 'string' && /^\/media\/[0-9a-f-]{36}/.test(value)) {
          const oldId = value.split('/')[2].split('?')[0],
            mapKey = oldId + ':' + (targetTournament || '');
          if (mediaMap.has(mapKey)) return '/media/' + mediaMap.get(mapKey);
          const [old] = await tx.select().from(s.mediaAsset).where(eq(s.mediaAsset.id, oldId));
          if (
            !old ||
            old.editionId !== sourceId ||
            !old.public ||
            !old.approved ||
            old.category === 'proof'
          )
            return '';
          const mid = randomUUID();
          let bytes = await localStorage.get(old.key),
            mime = old.mime,
            width = old.width,
            height = old.height;
          if (mime === 'image/svg+xml') {
            const sharp = (await import('sharp')).default;
            const result = await sharp(bytes, { limitInputPixels: 24000000 })
              .resize({ width: 1200, height: 1200, fit: 'inside', withoutEnlargement: true })
              .webp()
              .toBuffer({ resolveWithObject: true });
            bytes = result.data;
            mime = 'image/webp';
            width = result.info.width;
            height = result.info.height;
          }
          const key = mid + (mime === 'application/pdf' ? '.pdf' : '.webp');
          await localStorage.put(key, bytes);
          createdKeys.push(key);
          let thumbnailKey: null | string = null;
          if (old.thumbnailKey) {
            thumbnailKey = mid + '-thumb.webp';
            await localStorage.put(thumbnailKey, await localStorage.get(old.thumbnailKey));
            createdKeys.push(thumbnailKey);
          }
          await tx.insert(s.mediaAsset).values({
            id: mid,
            editionId: id,
            tournamentId: targetTournament,
            key,
            thumbnailKey,
            mime,
            size: bytes.length,
            width,
            height,
            alt: old.alt,
            category: old.category,
            public: false,
            approved: false,
          });
          mediaMap.set(mapKey, mid);
          return '/media/' + mid;
        }
        if (Array.isArray(value)) {
          const result = await Promise.all(value.map((v) => cloneData(v, targetTournament)));
          return result.filter((v) => !v || typeof v !== 'object' || !('url' in v) || v.url);
        }
        if (value && typeof value === 'object') {
          const entries = await Promise.all(
            Object.entries(value).map(async ([k, v]) => [
              k,
              k === 'mediaIds' ? [] : await cloneData(v, targetTournament),
            ]),
          );
          return Object.fromEntries(entries);
        }
        return value;
      }
      const original = source.draft as any;
      const data = parseContent('edition', {
        ...original,
        ...(!options.include.includes('general')
          ? {
              description: { fr: '', en: '' },
              venue: { fr: '', en: '' },
              address: '',
              contactEmail: '',
              discord: '',
              socials: [],
            }
          : {}),
        ...(!options.include.includes('identity')
          ? { poster: '', logo: '', identity: { primary: '#42E1DD', secondary: '#52DFAE' } }
          : {}),
        name: options.name,
        slug: options.slug,
        year: options.year,
        start: null,
        end: null,
        priceCents: null,
        registrationEnabled: false,
        registrationOpen: null,
        registrationClose: null,
      });
      if (!options.include.includes('rules')) {
        data.rules = { fr: '', en: '' };
        data.documents = [];
      }
      const copied = await cloneData(data);
      const [editionRow] = await tx
        .insert(s.cmsResource)
        .values({
          id,
          editionId: id,
          kind: 'edition',
          key: id,
          draft: copied,
          review: [
            'dates',
            'prices',
            'quotas',
            'sponsors',
            'registration',
            ...(options.include.includes('identity') ? ['identity'] : []),
          ],
        })
        .returning();
      await syncReferences(tx, editionRow, copied, null);
      await tx.insert(s.roleAssignment).values({
        userId: actor.user.id,
        roleId: baseRoles.comitee,
        scope: 'edition',
        editionId: id,
      });
      const mapping = new Map<string, string>();
      const children = await tx
        .select()
        .from(s.cmsResource)
        .where(and(eq(s.cmsResource.editionId, sourceId), isNull(s.cmsResource.deletedAt)));
      if (options.include.includes('tournaments'))
        for (const child of children.filter((c) => c.kind === 'tournament')) {
          const tid = randomUUID(),
            d = {
              ...(child.draft as any),
              maxEntries: null,
              registrationEnabled: false,
              registrationOpen: null,
              registrationClose: null,
              rosterDeadline: null,
              proposedFeeCents: null,
              substituteFeeCents: null,
              freeAdmissionIncluded: false,
              paymentTerms: { fr: '', en: '' },
              feeApproved: false,
              incompatibleTournamentIds: [],
              rewards: { fr: '', en: '' },
              ...(!options.include.includes('identity') ? { image: '', logo: '' } : {}),
              ...(!options.include.includes('rules')
                ? { rules: { fr: '', en: '' }, documents: [] }
                : {}),
            };
          mapping.set(child.id, tid);
          await tx.insert(s.tournament).values({
            id: tid,
            legacyId: tid,
            editionId: id,
            slug: d.slug,
            name: d.name,
            confirmed: d.confirmed,
            maxEntries: null,
          });
          await ensureTournamentRole(tid, tx);
          const tournamentData = parseContent('tournament', await cloneData(d, tid));
          const [tournamentRow] = await tx
            .insert(s.cmsResource)
            .values({
              id: tid,
              editionId: id,
              tournamentId: tid,
              kind: 'tournament',
              key: tid,
              draft: tournamentData,
            })
            .returning();
          await syncReferences(tx, tournamentRow, tournamentData, null);
          if (options.include.includes('forms')) {
            const [f] = await tx
              .select()
              .from(s.formVersion)
              .where(eq(s.formVersion.tournamentId, child.id))
              .orderBy(desc(s.formVersion.version))
              .limit(1);
            if (f) {
              const definition = structuredClone(f.definition) as any;
              for (const field of definition.fields) field.id = randomUUID();
              await tx
                .insert(s.formVersion)
                .values({ tournamentId: tid, version: 1, definition, state: 'draft' });
            }
          }
        }
      const pageGroups: Record<string, string> = {
        infos: 'practical',
        participation: 'practical',
        faq: 'faq',
        reglements: 'rules',
      };
      for (const child of children) {
        if (
          child.kind === 'edition' ||
          child.kind === 'tournament' ||
          ['sponsor', 'result', 'sponsor-tier'].includes(child.kind)
        )
          continue;
        const include =
          child.kind === 'page'
            ? options.include.includes(pageGroups[child.key] || 'general')
            : child.kind === 'schedule'
              ? options.include.includes('schedule')
              : child.kind === 'activity' && options.include.includes('general');
        if (!include) continue;
        if (child.tournamentId && !mapping.has(child.tournamentId)) continue;
        const d = {
          ...child.draft,
          ...(child.kind === 'schedule' ? { start: null, end: null } : {}),
          logo: '',
          image: '',
          mediaIds: [],
        };
        const childData = await cloneData(
          d,
          child.tournamentId ? mapping.get(child.tournamentId) : undefined,
        );
        const [childRow] = await tx
          .insert(s.cmsResource)
          .values({
            editionId: id,
            tournamentId: child.tournamentId ? mapping.get(child.tournamentId) : null,
            kind: child.kind,
            key: child.key,
            draft: childData,
            order: child.order,
          })
          .returning();
        await syncReferences(tx, childRow, childData, null);
      }
      if (options.include.includes('catering'))
        await (await import('../catering/duplicate')).duplicateFoodStructure(tx, sourceId, id);
      await audit(tx, actor, 'edition.duplicated', id, id);
      await audit(tx, actor, 'permission.granted', id, id);
      return { id };
    });
  } catch (e) {
    for (const key of createdKeys) await localStorage.remove(key);
    throw e;
  }
}
export async function saveForm(
  actor: Principal,
  tournamentId: string,
  definition: unknown,
  publish = false,
) {
  requireRecent(actor);
  const [t] = await getDb().select().from(s.tournament).where(eq(s.tournament.id, tournamentId));
  if (!t) throw new AccessError('NOT_FOUND', 404);
  await authorize(actor, 'form.manage', { editionId: t.editionId, tournamentId });
  const value = formSchema.parse(definition);
  return getDb().transaction(async (tx) => {
    await tx.select().from(s.tournament).where(eq(s.tournament.id, tournamentId)).for('update');
    const [last] = await tx
      .select()
      .from(s.formVersion)
      .where(eq(s.formVersion.tournamentId, tournamentId))
      .orderBy(desc(s.formVersion.version))
      .limit(1);
    let row;
    if (last?.state === 'draft') {
      [row] = await tx
        .update(s.formVersion)
        .set({ definition: value, state: publish ? 'published' : 'draft' })
        .where(eq(s.formVersion.id, last.id))
        .returning();
    } else {
      [row] = await tx
        .insert(s.formVersion)
        .values({
          tournamentId,
          version: (last?.version || 0) + 1,
          definition: value,
          state: publish ? 'published' : 'draft',
        })
        .returning();
    }
    await audit(
      tx,
      actor,
      publish ? 'form.published' : 'form.updated',
      row.id,
      t.editionId,
      tournamentId,
    );
    return row;
  });
}
export async function getForms(actor: Principal, tournamentId: string) {
  const [t] = await getDb().select().from(s.tournament).where(eq(s.tournament.id, tournamentId));
  if (!t) throw new AccessError('NOT_FOUND', 404);
  await authorize(actor, 'form.manage', { editionId: t.editionId, tournamentId });
  return getDb()
    .select()
    .from(s.formVersion)
    .where(eq(s.formVersion.tournamentId, tournamentId))
    .orderBy(desc(s.formVersion.version));
}
