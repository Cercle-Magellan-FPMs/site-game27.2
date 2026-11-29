import { it, expect } from 'vitest';
import { normalisePhone, profileInput } from '../src/server/services/profile';
it('normalises international numbers and keeps phone optional', () => {
  expect(normalisePhone('0470 12 34 56')).toBe('+32470123456');
  expect(normalisePhone('+33 6 12 34 56 78')).toBe('+33612345678');
  expect(normalisePhone('')).toBeNull();
  expect(() => normalisePhone('123')).toThrow();
  expect(
    profileInput.safeParse({
      firstName: 'Player',
      lastName: 'One',
      language: 'fr',
      role: 'superadmin',
    }).success,
  ).toBe(false);
});
