import { describe, it, expect } from 'vitest';
import { localDate, zonedDate } from '../src/lib/cms-fields';
import {
  formSchema,
  tournamentInput,
  validateConsistency,
  missingTranslations,
} from '../src/server/cms/model';
describe('CMS validation and local dates', () => {
  it('preserves Brussels winter and summer instants and rejects the DST gap', () => {
    expect(localDate('2027-03-05T17:00:00Z', 'Europe/Brussels')).toBe('2027-03-05T18:00');
    expect(zonedDate('2027-07-01T18:00', 'Europe/Brussels')).toBe('2027-07-01T16:00:00.000Z');
    expect(() => zonedDate('2027-03-28T02:30', 'Europe/Brussels')).toThrow('INVALID_LOCAL_DATE');
  });
  it('allows optional capacity and separates unpaid unknown fees from zero', () => {
    const d = tournamentInput.parse({
      name: 'Game',
      slug: 'game',
      description: { fr: 'Test', en: '' },
    });
    expect(d.maxEntries).toBeNull();
    expect(d.proposedFeeCents).toBeNull();
    expect(() => validateConsistency('tournament', { ...d, minPlayers: 3, maxPlayers: 1 })).toThrow(
      'INVALID_ROSTER',
    );
    expect(() =>
      validateConsistency('tournament', { ...d, proposedFeeCents: 0, feeApproved: false }, true),
    ).toThrow('FINANCE_REVIEW_REQUIRED');
  });
  it('finds missing translations without inventing English content', () => {
    expect(
      missingTranslations({ title: { fr: 'Titre', en: '' }, description: { fr: '', en: '' } }),
    ).toEqual(['title']);
  });
  it('rejects secret and contact fields, contradictory ranges and duplicate field IDs', () => {
    const f = {
      id: '27000000-0000-4000-8000-000000000001',
      type: 'number',
      label: { fr: 'Rang', en: 'Rank' },
      description: { fr: '', en: '' },
      required: false,
      order: 0,
      scope: 'individual',
      purpose: 'rank',
      options: [],
    };
    expect(formSchema.safeParse({ fields: [{ ...f, min: 10, max: 1 }] }).success).toBe(false);
    expect(formSchema.safeParse({ fields: [f, f] }).success).toBe(false);
    for (const name of ['Mot de passe', 'Password', 'Email', 'IBAN', 'Santé'])
      expect(
        formSchema.safeParse({ fields: [{ ...f, label: { fr: name, en: '' } }] }).success,
      ).toBe(false);
  });
});
