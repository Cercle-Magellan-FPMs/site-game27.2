import { and, eq, isNull, or, sql } from 'drizzle-orm';
import { randomUUID } from 'node:crypto';
import { getDb } from '../db';
import * as s from '../db/schema';
import { AccessError, type Principal } from '../auth/context';
import { optimiseMedia } from '../cms/media';
import { localStorage } from '../cms/storage';
import { foodAudit, foodGates, foodPermit } from './common';
import { foodLabel } from './model';
export async function uploadFoodPhoto(
  actor: Principal,
  input: { editionId: string; productId: string; alt: unknown; bytes: Buffer },
) {
  await foodPermit(actor, 'food.configure', input.editionId, true);
  const [product] = await getDb()
    .select({ id: s.foodProduct.id })
    .from(s.foodProduct)
    .where(
      and(eq(s.foodProduct.id, input.productId), eq(s.foodProduct.editionId, input.editionId)),
    );
  if (!product) throw new AccessError('INVALID_SCOPE', 400);
  const alt = foodLabel.parse(input.alt);
  if (!alt.fr) throw new AccessError('INVALID_INPUT', 400);
  const b = input.bytes;
  if (!(
    (b[0] === 255 && b[1] === 216) ||
    b.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10])) ||
    (b.subarray(0, 4).toString() === 'RIFF' && b.subarray(8, 12).toString() === 'WEBP')
  ))
    throw new AccessError('INVALID_FILE', 400);
  const media = await optimiseMedia(b),
    id = randomUUID(),
    key = id + '.webp',
    thumbnailKey = id + '-thumb.webp';
  try {
    await localStorage.put(key, media.bytes);
    await localStorage.put(thumbnailKey, media.thumbnail);
    return await getDb().transaction(async (tx) => {
      const [row] = await tx
        .insert(s.mediaAsset)
        .values({
          id,
          editionId: input.editionId,
          key,
          thumbnailKey,
          mime: media.mime,
          size: media.bytes.length,
          width: media.width,
          height: media.height,
          alt,
          category: 'food',
        })
        .returning();
      await tx
        .insert(s.foodMedia)
        .values({ mediaId: id, editionId: input.editionId, productId: product.id });
      await foodAudit(tx, actor, 'food.photo-uploaded', input.editionId, id);
      return row;
    });
  } catch (error) {
    await localStorage.remove(key);
    await localStorage.remove(thumbnailKey);
    throw error;
  }
}
export async function foodPhotos(actor: Principal, editionId: string, productId?: string) {
  await foodPermit(actor, 'food.configure', editionId);
  if (productId) {
    const [p] = await getDb()
      .select({ id: s.foodProduct.id })
      .from(s.foodProduct)
      .where(and(eq(s.foodProduct.id, productId), eq(s.foodProduct.editionId, editionId)));
    if (!p) throw new AccessError('INVALID_SCOPE', 400);
  }
  return getDb()
    .select({
      id: s.mediaAsset.id,
      alt: s.mediaAsset.alt,
      public: s.mediaAsset.public,
      approved: s.mediaAsset.approved,
      mime: s.mediaAsset.mime,
      category: s.mediaAsset.category,
      rightsReference: s.mediaAsset.rightsReference,
    })
    .from(s.mediaAsset)
    .where(
      and(
        eq(s.mediaAsset.editionId, editionId),
        isNull(s.mediaAsset.tournamentId),
        sql`${s.mediaAsset.mime} like 'image/%'`,
        or(
          and(
            eq(s.mediaAsset.public, true),
            eq(s.mediaAsset.approved, true),
            sql`${s.mediaAsset.category}<>'proof'`,
          ),
          sql`exists(select 1 from food_media fm where fm.media_id=${s.mediaAsset.id} and fm.edition_id=${editionId} ${productId ? sql`and fm.product_id=${productId}` : sql``})`,
        ),
      ),
    )
    .limit(200);
}
export async function publishedFoodPhoto(id: string, editionId: string) {
  if (!foodGates().menu) return false;
  const result = await getDb().execute(
    sql`select 1 from food_product p join food_configuration c on c.edition_id=p.edition_id join cms_resource e on e.id=p.edition_id where p.edition_id=${editionId} and p.published_photo_id=${id} and p.archived_at is null and p.published is not null and (p.published_category_id is null or exists(select 1 from food_category fc where fc.id=p.published_category_id and fc.edition_id=p.edition_id and fc.published is not null and fc.archived_at is null)) and c.published->>'menuPublished'='true' and e.state in ('published','archived') and e.deleted_at is null limit 1`,
  );
  return result.rowCount !== 0;
}
export async function permitFoodPhoto(actor: Principal, id: string, editionId: string) {
  const [tag] = await getDb()
    .select()
    .from(s.foodMedia)
    .where(and(eq(s.foodMedia.mediaId, id), eq(s.foodMedia.editionId, editionId)));
  if (!tag) throw new AccessError('NOT_FOUND', 404);
  try {
    await foodPermit(actor, 'food.configure', editionId);
    return;
  } catch (error) {
    if (!(error instanceof AccessError)) throw error;
  }
  await foodPermit(actor, 'food.read', editionId);
  const [reference] = await getDb()
    .select({ id: s.foodProduct.id })
    .from(s.foodProduct)
    .where(and(eq(s.foodProduct.editionId, editionId), eq(s.foodProduct.publishedPhotoId, id)));
  if (!reference) throw new AccessError('NOT_FOUND', 404);
}
