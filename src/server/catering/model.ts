import { z } from 'zod';
/** Reservation data is separate from the financial ledger. Prices are descriptive only. */
export const foodPair = z
  .object({ fr: z.string().trim().max(4000), en: z.string().trim().max(4000) })
  .strict();
const time = z.iso.datetime({ offset: true });
const count = z.number().int().min(0).max(1000000);
export const foodLabel = foodPair.extend({
  fr: z.string().trim().max(150),
  en: z.string().trim().max(150),
});
export const foodCategory = z
  .object({
    title: foodLabel,
    description: foodPair.default({ fr: '', en: '' }),
    order: z.number().int().min(0).max(100000).default(0),
  })
  .strict();
const indicativeCents = z.number().int().min(0).max(100000000).nullable();
export const cateringConfig = z
  .object({
    menuPublished: z.boolean().default(false),
    reservationsEnabled: z.boolean().default(false),
    kitchenEnabled: z.boolean().default(false),
    currency: z
      .string()
      .regex(/^[A-Z]{3}$/)
      .default('EUR'),
    eligibility: z
      .enum(['accepted-event-registration', 'verified-account'])
      .default('accepted-event-registration'),
    minLeadMinutes: z.number().int().min(0).max(10080).default(0),
    modifyLeadMinutes: z.number().int().min(0).max(10080).default(0),
    cancelLeadMinutes: z.number().int().min(0).max(10080).default(0),
    cutoffAt: time.nullable().default(null),
    terms: foodPair.default({ fr: '', en: '' }),
  })
  .strict();
const overridePrice = z
  .object({
    mode: z.enum(['inherit', 'specified', 'unknown']).default('inherit'),
    cents: indicativeCents.default(null),
  })
  .strict()
  .superRefine((price, context) => {
    if ((price.mode === 'specified') !== (price.cents !== null))
      context.addIssue({ code: 'custom', message: 'INVALID_INDICATIVE_PRICE' });
  });
const variant = z
  .object({
    id: z.uuid(),
    title: foodLabel,
    archived: z.boolean().default(false),
    stockTotal: count.nullable().default(null),
    price: overridePrice.default({ mode: 'inherit', cents: null }),
  })
  .strict();
const option = z
  .object({
    id: z.uuid(),
    title: foodLabel,
    archived: z.boolean().default(false),
    extraIndicativeCents: indicativeCents.default(0),
  })
  .strict();
const group = z
  .object({
    id: z.uuid(),
    title: foodLabel,
    minChoices: z.number().int().min(0).max(20).default(0),
    maxChoices: z.number().int().min(1).max(20).default(1),
    choices: z.array(option).min(1).max(20),
  })
  .strict()
  .superRefine((group, context) => {
    if (
      group.minChoices > group.maxChoices ||
      group.maxChoices > group.choices.filter((c) => !c.archived).length
    )
      context.addIssue({ code: 'custom', message: 'INVALID_FOOD_OPTIONS' });
  });
export const foodProduct = z
  .object({
    title: foodLabel,
    description: foodPair.default({ fr: '', en: '' }),
    categoryId: z.uuid().nullable().default(null),
    photoId: z.uuid().nullable().default(null),
    indicativePriceCents: indicativeCents.default(null),
    currency: z
      .string()
      .regex(/^[A-Z]{3}$/)
      .default('EUR'),
    allergens: z.array(foodPair).max(30).default([]),
    allergensConfirmed: z.boolean().default(false),
    stockMode: z.enum(['unconfigured', 'limited', 'unlimited']).default('unconfigured'),
    stockTotal: count.nullable().default(null),
    maxPerUser: z.number().int().min(1).max(1000).nullable().default(null),
    portionsPerUnit: z.number().int().min(1).max(100).default(1),
    variants: z.array(variant).max(50).default([]),
    optionGroups: z.array(group).max(10).default([]),
    available: z.boolean().default(false),
    allSlots: z.boolean().default(false),
    slotIds: z.array(z.uuid()).max(300).default([]),
    availableFrom: time.nullable().default(null),
    availableUntil: time.nullable().default(null),
    order: z.number().int().min(0).max(100000).default(0),
  })
  .strict()
  .superRefine((product, context) => {
    if (product.stockMode === 'limited' && product.stockTotal === null)
      context.addIssue({ code: 'custom', message: 'FOOD_STOCK_REQUIRED' });
    if (product.stockMode === 'unlimited' && product.stockTotal !== null)
      context.addIssue({ code: 'custom', message: 'INVALID_FOOD_STOCK' });
    const ids = [
      ...product.variants.map((v) => v.id),
      ...product.optionGroups.flatMap((g) => [g.id, ...g.choices.map((c) => c.id)]),
    ];
    if (
      new Set(ids).size !== ids.length ||
      new Set(product.slotIds).size !== product.slotIds.length
    )
      context.addIssue({ code: 'custom', message: 'DUPLICATE_FOOD_ID' });
    if (
      product.availableFrom &&
      product.availableUntil &&
      Date.parse(product.availableFrom) >= Date.parse(product.availableUntil)
    )
      context.addIssue({ code: 'custom', message: 'INVALID_FOOD_DATES' });
  });
export const foodSlot = z
  .object({
    label: foodLabel,
    startsAt: time,
    endsAt: time,
    status: z.enum(['draft', 'open', 'closed']).default('draft'),
    capacityMode: z.enum(['unconfigured', 'limited', 'unlimited']).default('unconfigured'),
    capacityOrders: z.number().int().min(1).max(100000).nullable().default(null),
    capacityPortions: z.number().int().min(1).max(1000000).nullable().default(null),
    minLeadMinutes: z.number().int().min(0).max(10080).default(0),
    cutoffAt: time.nullable().default(null),
    room: foodPair.default({ fr: '', en: '' }),
    closedReason: foodPair.default({ fr: '', en: '' }),
  })
  .strict()
  .superRefine((slot, context) => {
    if (
      slot.capacityMode === 'limited' &&
      slot.capacityOrders === null &&
      slot.capacityPortions === null
    )
      context.addIssue({ code: 'custom', message: 'FOOD_CAPACITY_REQUIRED' });
    if (
      slot.capacityMode === 'unlimited' &&
      (slot.capacityOrders !== null || slot.capacityPortions !== null)
    )
      context.addIssue({ code: 'custom', message: 'INVALID_FOOD_CAPACITY' });
    if (
      Date.parse(slot.endsAt) <= Date.parse(slot.startsAt) ||
      (slot.cutoffAt && Date.parse(slot.cutoffAt) > Date.parse(slot.startsAt))
    )
      context.addIssue({ code: 'custom', message: 'INVALID_FOOD_DATES' });
  });
export const reservationLine = z
  .object({
    productId: z.uuid(),
    productVersion: z.number().int().min(1),
    variantId: z.uuid().nullable().default(null),
    optionIds: z.array(z.uuid()).max(200).default([]),
    quantity: z.number().int().min(1).max(100),
  })
  .strict();
export const reservationInput = z
  .object({
    editionId: z.uuid(),
    slotId: z.uuid(),
    lines: z.array(reservationLine).min(1).max(20),
    note: z.string().trim().max(300).default(''),
    idempotencyKey: z.uuid(),
  })
  .strict();
export type FoodProduct = z.infer<typeof foodProduct>;
export const foodStates = [
  'draft',
  'reserved',
  'preparing',
  'ready',
  'collected',
  'cancelled',
  'no-show',
] as const;
export type FoodState = (typeof foodStates)[number];
/** Participant changes stop when preparation begins; operational corrections need separate service authorisation. */
export function participantCanChange(
  state: FoodState,
  slotStartsAt: string,
  leadMinutes: number,
  now: Date,
) {
  return (
    ['draft', 'reserved'].includes(state) &&
    now.getTime() < Date.parse(slotStartsAt) - leadMinutes * 60000
  );
}
export function foodSlotOpen(
  config: z.infer<typeof cateringConfig>,
  slot: z.infer<typeof foodSlot>,
  now: Date,
) {
  const current = now.getTime();
  return (
    config.reservationsEnabled &&
    slot.status === 'open' &&
    slot.capacityMode !== 'unconfigured' &&
    current <
      Date.parse(slot.startsAt) - Math.max(config.minLeadMinutes, slot.minLeadMinutes) * 60000 &&
    (!config.cutoffAt || current < Date.parse(config.cutoffAt)) &&
    (!slot.cutoffAt || current < Date.parse(slot.cutoffAt))
  );
}
export function configuredFoodPrice(
  product: FoodProduct,
  variantId: string | null,
  optionIds: string[],
) {
  const variant = variantId
    ? product.variants.find((v) => v.id === variantId && !v.archived)
    : undefined;
  if (variantId && !variant) throw Error('INVALID_FOOD_VARIANT');
  if (product.variants.some((v) => !v.archived) && !variant) throw Error('FOOD_VARIANT_REQUIRED');
  let value =
    variant?.price.mode === 'specified'
      ? variant.price.cents
      : variant?.price.mode === 'unknown'
        ? null
        : product.indicativePriceCents;
  if (new Set(optionIds).size !== optionIds.length) throw Error('INVALID_FOOD_OPTIONS');
  const allowed = new Set(
    product.optionGroups.flatMap((g) => g.choices.filter((c) => !c.archived).map((c) => c.id)),
  );
  if (optionIds.some((id) => !allowed.has(id))) throw Error('INVALID_FOOD_OPTIONS');
  for (const group of product.optionGroups) {
    const chosen = group.choices.filter((c) => optionIds.includes(c.id) && !c.archived);
    if (chosen.length < group.minChoices || chosen.length > group.maxChoices)
      throw Error('INVALID_FOOD_OPTIONS');
    for (const choice of chosen)
      value =
        value === null || choice.extraIndicativeCents === null
          ? null
          : value + choice.extraIndicativeCents;
  }
  return value;
}
export function assertFoodPublication(product: FoodProduct) {
  if (
    !product.title.fr ||
    !product.title.en ||
    !product.allergensConfirmed ||
    (product.available && product.stockMode === 'unconfigured')
  )
    throw Error('FOOD_REVIEW_REQUIRED');
  for (const title of [
    ...product.variants.filter((v) => !v.archived).map((v) => v.title),
    ...product.optionGroups.flatMap((g) => [
      g.title,
      ...g.choices.filter((c) => !c.archived).map((c) => c.title),
    ]),
    ...product.allergens,
  ])
    if (!title.fr || !title.en) throw Error('FOOD_TRANSLATIONS_REQUIRED');
}

export type CateringConfig = z.infer<typeof cateringConfig>;
export type FoodCategory = z.infer<typeof foodCategory>;
export type FoodSlot = z.infer<typeof foodSlot>;

export type FoodLineSnapshot = {
  productVersion: number;
  title: z.infer<typeof foodLabel>;
  variantTitle: z.infer<typeof foodLabel> | null;
  options: {
    id: string;
    groupId: string;
    title: z.infer<typeof foodLabel>;
    groupTitle: z.infer<typeof foodLabel>;
  }[];
  indicativeUnitPriceCents: number | null;
  currency: string;
  portionsPerUnit: number;
};
export type FoodEventDetails = {
  lineCount?: number;
  portions?: number;
  previousSlotId?: string;
  newSlotId?: string;
  inventoryReleased?: boolean;
};
