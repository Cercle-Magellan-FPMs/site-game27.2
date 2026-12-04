import sharp from 'sharp';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { mkdtemp, writeFile, readFile, rm, stat } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { randomUUID } from 'node:crypto';
import { and, eq, isNull, inArray, sql } from 'drizzle-orm';
import { z } from 'zod';
import { getDb } from '../db';
import * as s from '../db/schema';
import { authorize } from '../services/permissions';
import { AccessError, requireRecent, type Principal } from '../auth/context';
import { localStorage } from './storage';
import { pair } from './model';
import { audit } from './service';
const run = promisify(execFile);
const pdfTool = (name: string) =>
  process.env.PDF_BIN_DIR ? path.join(process.env.PDF_BIN_DIR, name) : name;
export const MAX_UPLOAD = 10 * 1024 * 1024;
let conversions = 0;
export async function optimiseMedia(bytes: Buffer) {
  if (!bytes.length || bytes.length > MAX_UPLOAD) throw new AccessError('INVALID_FILE', 400);
  if (conversions >= 2) throw new AccessError('MEDIA_BUSY', 429);
  conversions++;
  try {
    if (bytes.subarray(0, 5).toString() === '%PDF-') {
      const dir = await mkdtemp(path.join(tmpdir(), 'game-pdf-'));
      try {
        const input = path.join(dir, 'input.pdf'),
          output = path.join(dir, 'safe.pdf'),
          thumb = path.join(dir, 'thumb');
        await writeFile(input, bytes, { mode: 0o600 });
        const options = {
          timeout: 15000,
          maxBuffer: 1024 * 1024,
          cwd: dir,
          env: { PATH: process.env.PATH || '/usr/bin:/bin', LANG: 'C.UTF-8' },
        };
        const info = await run(pdfTool('pdfinfo'), [input], options);
        const pages = Number(info.stdout.match(/^Pages:\s+(\d+)/m)?.[1]);
        if (!pages || pages > 50 || /Encrypted:\s+yes/i.test(info.stdout))
          throw new AccessError('INVALID_FILE', 400);
        await run(pdfTool('pdftocairo'), ['-pdf', input, output], options);
        if ((await stat(output)).size > MAX_UPLOAD) throw new AccessError('INVALID_FILE', 400);
        await run(
          pdfTool('pdftocairo'),
          ['-f', '1', '-l', '1', '-singlefile', '-scale-to', '512', '-png', output, thumb],
          options,
        );
        return {
          bytes: await readFile(output),
          thumbnail: await sharp(await readFile(thumb + '.png'))
            .webp()
            .toBuffer(),
          mime: 'application/pdf',
          extension: 'pdf',
          width: null,
          height: null,
        };
      } finally {
        await rm(dir, { recursive: true, force: true });
      }
    }
    const start = bytes.subarray(0, 1024).toString().trim();
    const imageMagic =
      (bytes[0] === 0xff && bytes[1] === 0xd8) ||
      bytes.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10])) ||
      (bytes.subarray(0, 4).toString() === 'RIFF' && bytes.subarray(8, 12).toString() === 'WEBP');
    const svg = /^(?:<\?xml[^>]*>\s*)?<svg\b/.test(start);
    if (!imageMagic && !svg) throw new AccessError('INVALID_FILE', 400);
    if (
      svg &&
      /<!|<script|foreignObject|\bon\w+\s*=|\b(?:href|src)\s*=|@import|url\(\s*[^#]|https?:|file:/i.test(
        bytes.toString().replace(/http:\/\/www\.w3\.org\/\d{4}\/svg/g, ''),
      )
    )
      throw new AccessError('INVALID_FILE', 400);
    const image = sharp(bytes, { limitInputPixels: 24000000, failOn: 'warning' });
    const meta = await image.metadata();
    if (
      !meta.width ||
      !meta.height ||
      meta.width > 8000 ||
      meta.height > 8000 ||
      (meta.pages || 1) > 1
    )
      throw new AccessError('INVALID_FILE', 400);
    const result = await image
      .rotate()
      .resize({ width: 2400, height: 2400, fit: 'inside', withoutEnlargement: true })
      .webp({ quality: 85 })
      .toBuffer({ resolveWithObject: true });
    return {
      bytes: result.data,
      thumbnail: await sharp(result.data)
        .resize({ width: 480, height: 480, fit: 'inside', withoutEnlargement: true })
        .webp({ quality: 75 })
        .toBuffer(),
      mime: 'image/webp',
      extension: 'webp',
      width: result.info.width,
      height: result.info.height,
    };
  } catch (e) {
    if (e instanceof AccessError) throw e;
    throw new AccessError('INVALID_FILE', 400);
  } finally {
    conversions--;
  }
}
export async function permitMedia(
  actor: Principal,
  editionId: string,
  tournamentId?: string | null,
  publish = false,
) {
  await authorize(actor, publish ? 'media.publish' : 'media.manage', {
    editionId,
    tournamentId: tournamentId || undefined,
  });
  if (tournamentId) {
    const [t] = await getDb()
      .select()
      .from(s.tournament)
      .where(and(eq(s.tournament.id, tournamentId), eq(s.tournament.editionId, editionId)));
    if (!t) throw new AccessError('INVALID_SCOPE', 400);
  }
}
export async function uploadMedia(
  actor: Principal,
  input: {
    editionId: string;
    tournamentId?: string;
    alt: unknown;
    category: string;
    bytes: Buffer;
  },
) {
  requireRecent(actor);
  await permitMedia(actor, input.editionId, input.tournamentId);
  const alt = pair.parse(input.alt);
  if (!alt.fr.trim()) throw new AccessError('INVALID_INPUT', 400);
  const category = z
    .enum(['poster', 'logo', 'photo', 'illustration', 'document', 'rules', 'proof'])
    .parse(input.category);
  const media = await optimiseMedia(input.bytes),
    id = randomUUID(),
    key = `${id}.${media.extension}`,
    thumbnailKey = `${id}-thumb.webp`;
  await localStorage.put(key, media.bytes);
  await localStorage.put(thumbnailKey, media.thumbnail);
  try {
    return await getDb().transaction(async (tx) => {
      const [row] = await tx
        .insert(s.mediaAsset)
        .values({
          id,
          editionId: input.editionId,
          tournamentId: input.tournamentId,
          key,
          thumbnailKey,
          mime: media.mime,
          size: media.bytes.length,
          width: media.width,
          height: media.height,
          alt,
          category,
        })
        .returning();
      await audit(tx, actor, 'media.uploaded', id, row.editionId, row.tournamentId);
      return row;
    });
  } catch (e) {
    await localStorage.remove(key);
    await localStorage.remove(thumbnailKey);
    throw e;
  }
}
export async function listMedia(
  actor: Principal,
  editionId: string,
  tournamentId?: string,
  page = 1,
  q = '',
  category?: string,
  visibility?: string,
) {
  await permitMedia(actor, editionId, tournamentId);
  const filter = [eq(s.mediaAsset.editionId, editionId)];
  if (tournamentId) filter.push(eq(s.mediaAsset.tournamentId, tournamentId));
  if (q)
    filter.push(
      sql`lower(${s.mediaAsset.alt}::text) like ${'%' + q.toLowerCase().replace(/[\\%_]/g, '\\$&') + '%'}`,
    );
  if (category) filter.push(eq(s.mediaAsset.category, category));
  if (visibility) filter.push(eq(s.mediaAsset.public, visibility === 'public'));
  const [{ count }] = await getDb()
    .select({ count: sql<number>`count(*)::int` })
    .from(s.mediaAsset)
    .where(and(...filter));
  const rows = await getDb()
    .select()
    .from(s.mediaAsset)
    .where(and(...filter))
    .orderBy(s.mediaAsset.createdAt, s.mediaAsset.id)
    .limit(20)
    .offset((page - 1) * 20);
  return { rows, total: count, page };
}
export async function publishMedia(
  actor: Principal,
  id: string,
  input: { alt: unknown; public: boolean; rightsReference: string; proofId?: string | null },
) {
  requireRecent(actor);
  const [row] = await getDb().select().from(s.mediaAsset).where(eq(s.mediaAsset.id, id));
  if (!row) throw new AccessError('NOT_FOUND', 404);
  if (row.category === 'food')
    await (await import('../catering/common')).foodPermit(actor, 'food.publish', row.editionId);
  else await permitMedia(actor, row.editionId, row.tournamentId, true);
  const alt = pair.parse(input.alt);
  if (
    input.public &&
    (!alt.fr || !alt.en || !input.rightsReference.trim() || row.category === 'proof')
  )
    throw new AccessError('MEDIA_RIGHTS_REQUIRED', 400);
  if (input.proofId) {
    const [p] = await getDb().select().from(s.mediaAsset).where(eq(s.mediaAsset.id, input.proofId));
    if (!p || p.editionId !== row.editionId || p.public || p.category !== 'proof')
      throw new AccessError('INVALID_SCOPE', 400);
    await permitMedia(actor, p.editionId, p.tournamentId);
  }
  return getDb().transaction(async (tx) => {
    await tx.select().from(s.mediaAsset).where(eq(s.mediaAsset.id, id)).for('update');
    if (!input.public) {
      const [r] = await tx.select().from(s.mediaReference).where(eq(s.mediaReference.mediaId, id));
      const [food] = await tx
        .select({ id: s.foodProduct.id })
        .from(s.foodProduct)
        .where(and(eq(s.foodProduct.publishedPhotoId, id), isNull(s.foodProduct.archivedAt)))
        .limit(1);
      if (r || food) throw new AccessError('MEDIA_REFERENCED', 409);
    }
    const [updated] = await tx
      .update(s.mediaAsset)
      .set({
        alt,
        public: input.public,
        approved: input.public,
        rightsReference: input.rightsReference,
        proofId: input.proofId,
      })
      .where(eq(s.mediaAsset.id, id))
      .returning();
    await audit(tx, actor, 'media.publication-changed', id, row.editionId, row.tournamentId);
    return updated;
  });
}
export async function deleteMedia(actor: Principal, id: string) {
  requireRecent(actor);
  const [row] = await getDb().select().from(s.mediaAsset).where(eq(s.mediaAsset.id, id));
  if (!row) throw new AccessError('NOT_FOUND', 404);
  if (row.category === 'food')
    await (await import('../catering/common')).foodPermit(actor, 'food.configure', row.editionId);
  else await permitMedia(actor, row.editionId, row.tournamentId);
  await getDb().transaction(async (tx) => {
    await tx.select().from(s.mediaAsset).where(eq(s.mediaAsset.id, id)).for('update');
    const [ref] = await tx.select().from(s.mediaReference).where(eq(s.mediaReference.mediaId, id));
    const [proof] = await tx.select().from(s.mediaAsset).where(eq(s.mediaAsset.proofId, id));
    const [badge] = await tx
      .select({ id: s.badgeTemplate.id })
      .from(s.badgeTemplate)
      .where(eq(s.badgeTemplate.logoMediaId, id))
      .limit(1);
    const [food] = await tx
      .select({ id: s.foodProduct.id })
      .from(s.foodProduct)
      .where(sql`${s.foodProduct.draftPhotoId}=${id} or ${s.foodProduct.publishedPhotoId}=${id}`)
      .limit(1);
    if (ref || proof || badge || food) throw new AccessError('MEDIA_REFERENCED', 409);
    await tx.delete(s.mediaAsset).where(eq(s.mediaAsset.id, id));
    await audit(tx, actor, 'media.deleted', id, row.editionId, row.tournamentId);
  });
  await localStorage.remove(row.key);
  if (row.thumbnailKey) await localStorage.remove(row.thumbnailKey);
}
export async function readMedia(id: string, actor?: Principal, thumbnail = false) {
  const [row] = await getDb().select().from(s.mediaAsset).where(eq(s.mediaAsset.id, id));
  if (!row) throw new AccessError('NOT_FOUND', 404);
  const [parent] = await getDb()
    .select()
    .from(s.cmsResource)
    .where(
      and(
        eq(s.cmsResource.id, row.editionId),
        inArray(s.cmsResource.state, ['published', 'archived']),
        isNull(s.cmsResource.deletedAt),
      ),
    );
  let visible = !!parent && row.public && row.approved;
  if (row.tournamentId) {
    const [t] = await getDb()
      .select()
      .from(s.cmsResource)
      .where(
        and(
          eq(s.cmsResource.id, row.tournamentId),
          eq(s.cmsResource.state, 'published'),
          isNull(s.cmsResource.deletedAt),
        ),
      );
    visible = visible && !!t && t.published?.visible !== false;
  }
  if (row.category === 'food') {
    visible =
      visible && (await (await import('../catering/media')).publishedFoodPhoto(id, row.editionId));
  } else if (visible && row.category !== 'photo') {
    const refs = await getDb()
      .select({ resource: s.cmsResource })
      .from(s.mediaReference)
      .innerJoin(s.cmsResource, eq(s.mediaReference.resourceId, s.cmsResource.id))
      .where(
        and(
          eq(s.mediaReference.mediaId, id),
          inArray(s.cmsResource.state, ['published', 'archived']),
          isNull(s.cmsResource.deletedAt),
        ),
      );
    visible = refs.some((r) => JSON.stringify(r.resource.published).includes(id));
  }
  if (!visible) {
    if (!actor) throw new AccessError('NOT_FOUND', 404);
    if (row.category === 'food')
      await (await import('../catering/media')).permitFoodPhoto(actor, id, row.editionId);
    else await permitMedia(actor, row.editionId, row.tournamentId);
  }
  const key = thumbnail && row.thumbnailKey ? row.thumbnailKey : row.key;
  return {
    bytes: await localStorage.get(key),
    mime: thumbnail && row.thumbnailKey ? 'image/webp' : row.mime,
  };
}
