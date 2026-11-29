import { z } from 'zod';
import { parsePhoneNumberFromString, getCountries, type CountryCode } from 'libphonenumber-js';
import { eq } from 'drizzle-orm';
import { getDb } from '../db';
import * as s from '../db/schema';
export function normalisePhone(input: string, country: string = 'BE') {
  if (!input.trim()) return null;
  const number = parsePhoneNumberFromString(input, country as CountryCode);
  if (!number?.isValid()) throw new Error('INVALID_PHONE');
  return number.number;
}
export const profileInput = z
  .object({
    firstName: z.string().trim().min(1).max(80),
    lastName: z.string().trim().min(1).max(80),
    nickname: z.string().trim().max(80).optional().default(''),
    discord: z.string().trim().max(80).optional().default(''),
    phone: z.string().max(30).optional().default(''),
    phoneCountry: z.enum(getCountries()).default('BE'),
    language: z.enum(['fr', 'en']),
  })
  .strict();
export async function updateProfile(userId: string, input: unknown) {
  const d = profileInput.parse(input);
  const phone = normalisePhone(d.phone, d.phoneCountry);
  await getDb().transaction(async (tx) => {
    await tx
      .update(s.user)
      .set({
        firstName: d.firstName,
        lastName: d.lastName,
        name: `${d.firstName} ${d.lastName}`,
        language: d.language,
        updatedAt: new Date(),
      })
      .where(eq(s.user.id, userId));
    await tx
      .insert(s.profile)
      .values({
        userId,
        nickname: d.nickname || null,
        discord: d.discord || null,
        phone,
        phoneCountry: d.phoneCountry,
      })
      .onConflictDoUpdate({
        target: s.profile.userId,
        set: {
          nickname: d.nickname || null,
          discord: d.discord || null,
          phone,
          phoneCountry: d.phoneCountry,
        },
      });
  });
}
