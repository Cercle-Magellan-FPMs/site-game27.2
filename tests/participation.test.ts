import { describe, it, expect } from 'vitest';
import { randomUUID } from 'node:crypto';
import {
  teamName,
  teamNameKey,
  regulationHash,
  validateAnswers,
  inWindow,
} from '../src/server/participation/model';
import { csvCell } from '../src/server/participation/admin';
describe('Participation input and evidence boundaries', () => {
  it('validates every field type, required false/zero values, scopes and unknown fields', () => {
    const types = [
      'short-text',
      'long-text',
      'number',
      'url',
      'select',
      'multi-select',
      'checkbox',
    ] as const;
    const fields = types.map((type, order) => ({
      id: randomUUID(),
      type,
      label: { fr: 'Jeu', en: 'Game' },
      description: { fr: '', en: '' },
      required: true,
      order,
      scope: 'individual',
      purpose: 'game-id',
      ...(type === 'number' ? { min: 0, max: 10 } : {}),
      options: type.includes('select') ? [{ id: 'one', label: { fr: 'Un', en: 'One' } }] : [],
    }));
    const values = ['Pseudo', 'Plus long', 0, 'https://example.invalid/game', 'one', ['one'], true];
    const data = Object.fromEntries(fields.map((f, i) => [f.id, values[i]]));
    expect(validateAnswers({ fields }, 'individual', data)).toEqual(data);
    expect(() =>
      validateAnswers({ fields }, 'individual', { ...data, [fields[2].id]: 11 }),
    ).toThrow();
    expect(() =>
      validateAnswers({ fields }, 'individual', { ...data, [fields[6].id]: false }),
    ).toThrow();
    expect(() => validateAnswers({ fields }, 'collective', data)).toThrow();
    expect(() =>
      validateAnswers({ fields }, 'individual', { ...data, [randomUUID()]: 'extra' }),
    ).toThrow();
  });
  it('uses deterministic rule fingerprints and does not conflate privacy policy with regulation acceptance', () => {
    const a = {
      rules: { fr: 'Règlement', en: 'Rules' },
      participationConditions: { fr: 'Conditions', en: 'Conditions' },
    };
    expect(regulationHash('edition', a)).toBe(
      regulationHash('edition', { ...a, privacyPolicy: 'Not a regulation' }),
    );
    expect(regulationHash('edition', a)).not.toBe(
      regulationHash('edition', { ...a, rules: { fr: 'Nouvelles règles', en: 'New rules' } }),
    );
  });
  it('normalizes team collisions and rejects impersonation, controls and active content', () => {
    expect(teamNameKey('  Équipe   Bleue ')).toBe(teamNameKey('équipe bleue'));
    expect(teamName.safeParse('Magellan').success).toBe(false);
    expect(teamName.safeParse('<script>x</script>').success).toBe(false);
    expect(teamName.safeParse('a\nb').success).toBe(false);
    expect(teamName.safeParse('Les Pixels (2)').success).toBe(true);
  });
  it('neutralizes CSV formulas, quotes and multiline cells and requires both dates to open a window', () => {
    for (const value of ['=1+1', ' +cmd', '-1', '@SUM(1)', '\t=1', '\rhello'])
      expect(csvCell(value).startsWith('"\'')).toBe(true);
    expect(csvCell('a"b\nc')).toBe('"a""b\nc"');
    expect(inWindow(null, new Date().toISOString())).toBe(false);
    expect(
      inWindow('2026-01-01T00:00:00Z', '2026-01-02T00:00:00Z', Date.parse('2026-01-01T12:00:00Z')),
    ).toBe(true);
  });
});
