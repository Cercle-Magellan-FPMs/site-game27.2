import { describe, it, expect } from 'vitest';
import { randomUUID } from 'node:crypto';
import {
  cateringConfig,
  foodProduct,
  foodSlot,
  configuredFoodPrice,
  foodSlotOpen,
  participantCanChange,
  reservationInput,
  assertFoodPublication,
} from '../src/server/catering/model';
describe('catering reservation domain', () => {
  it('starts closed and keeps unknown prices distinct from an explicit zero', () => {
    const config = cateringConfig.parse({});
    expect(config.menuPublished).toBe(false);
    expect(config.reservationsEnabled).toBe(false);
    expect(config.kitchenEnabled).toBe(false);
    const product = foodProduct.parse({ title: { fr: 'Produit fictif', en: 'Fictional product' } });
    expect(configuredFoodPrice(product, null, [])).toBeNull();
    expect(configuredFoodPrice({ ...product, indicativePriceCents: 0 }, null, [])).toBe(0);
    expect(product.allergensConfirmed).toBe(false);
    expect(() => assertFoodPublication(product)).toThrow('FOOD_REVIEW_REQUIRED');
  });
  it('validates choices and resolves only descriptive prices from the product definition', () => {
    const variantId = randomUUID(),
      choiceId = randomUUID(),
      groupId = randomUUID();
    const product = foodProduct.parse({
      title: { fr: 'Fictif', en: 'Fictional' },
      indicativePriceCents: 500,
      variants: [
        {
          id: variantId,
          title: { fr: 'Variante', en: 'Variant' },
          price: { mode: 'specified', cents: 700 },
        },
      ],
      optionGroups: [
        {
          id: groupId,
          title: { fr: 'Option', en: 'Option' },
          minChoices: 1,
          maxChoices: 1,
          choices: [
            { id: choiceId, title: { fr: 'Fictive', en: 'Fictional' }, extraIndicativeCents: 50 },
          ],
        },
      ],
    });
    expect(configuredFoodPrice(product, variantId, [choiceId])).toBe(750);
    expect(() => configuredFoodPrice(product, null, [choiceId])).toThrow('FOOD_VARIANT_REQUIRED');
    expect(() => configuredFoodPrice(product, variantId, [])).toThrow('INVALID_FOOD_OPTIONS');
    expect(() => configuredFoodPrice(product, variantId, [choiceId, choiceId])).toThrow(
      'INVALID_FOOD_OPTIONS',
    );
  });
  it('applies slot cutoffs and requires changes before preparation and deadline', () => {
    const slot = foodSlot.parse({
      label: { fr: 'Fictif', en: 'Fictional' },
      startsAt: '2028-03-05T12:00:00+01:00',
      endsAt: '2028-03-05T12:30:00+01:00',
      status: 'open',
      capacityMode: 'unlimited',
      minLeadMinutes: 30,
    });
    const config = cateringConfig.parse({ reservationsEnabled: true });
    expect(foodSlotOpen(config, slot, new Date('2028-03-05T11:29:00+01:00'))).toBe(true);
    expect(foodSlotOpen(config, slot, new Date('2028-03-05T11:30:00+01:00'))).toBe(false);
    expect(
      participantCanChange('preparing', slot.startsAt, 0, new Date('2028-03-05T10:00:00+01:00')),
    ).toBe(false);
    expect(
      participantCanChange('reserved', slot.startsAt, 30, new Date('2028-03-05T11:30:00+01:00')),
    ).toBe(false);
  });
  it('rejects financial state and client-provided totals from reservation commands', () => {
    const input = {
      editionId: randomUUID(),
      slotId: randomUUID(),
      lines: [{ productId: randomUUID(), productVersion: 1, quantity: 1 }],
      idempotencyKey: randomUUID(),
    };
    expect(reservationInput.parse(input).note).toBe('');
    expect(() => reservationInput.parse({ ...input, paid: true })).toThrow();
    expect(() => reservationInput.parse({ ...input, amountDue: 500 })).toThrow();
    expect(() =>
      reservationInput.parse({ ...input, lines: [{ ...input.lines[0], priceCents: 1 }] }),
    ).toThrow();
  });
});
