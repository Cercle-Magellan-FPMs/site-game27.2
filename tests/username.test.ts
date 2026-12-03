import { describe, expect, it } from 'vitest';
import { canonicalUsername } from '../src/lib/username';
describe('public username normalisation and impersonation boundaries', () => {
  it('canonicalises case, surrounding whitespace and compatibility characters', () => {
    expect(canonicalUsername('  Pixel_42  ')).toBe('pixel_42');
    expect(canonicalUsername('ＰＩＸＥＬ')).toBe('pixel');
  });
  it.each([
    'admin',
    'ADMIN',
    'magellan_support',
    'game27',
    'security_12',
    '_player',
    'player_',
    'ab',
    'a'.repeat(25),
    'élève',
    'player@example.invalid',
    'pi\u202exel',
    '<script>',
  ])('rejects unsafe or reserved identity %s', (value) => {
    expect(() => canonicalUsername(value)).toThrow('INVALID_USERNAME');
  });
});
