import { z } from 'zod';
export const kinds = [
  'edition',
  'tournament',
  'page',
  'activity',
  'schedule',
  'sponsor',
  'sponsor-tier',
  'announcement',
  'result',
] as const;
export type Kind = (typeof kinds)[number];
export const pair = z
  .object({ fr: z.string().max(30000), en: z.string().max(30000).optional().default('') })
  .strict();
export type Pair = z.infer<typeof pair>;
const slug = z
  .string()
  .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/)
  .max(100);
const date = z.iso.datetime({ offset: true }).nullable().default(null);
const url = z
  .string()
  .max(2048)
  .refine((v) => !v || /^https:\/\//i.test(v), 'HTTPS_REQUIRED')
  .default('');
const asset = z
  .string()
  .max(200)
  .refine(
    (v) =>
      !v ||
      /^\/media\/[0-9a-f-]{36}(?:\?thumbnail=1)?$/.test(v) ||
      /^\/images\/[a-zA-Z0-9_.-]+$/.test(v),
    'INVALID_MEDIA_URL',
  )
  .default('');
const cents = z.number().int().min(0).max(100000000).nullable().default(null);
const documents = z
  .array(z.object({ label: pair, url: asset }).strict())
  .max(20)
  .default([]);
const blocks = z
  .array(z.object({ id: z.string().max(100), title: pair, text: pair }).strict())
  .max(100)
  .default([]);
export const editionInput = z
  .object({
    documents,
    name: z.string().trim().min(1).max(150),
    year: z.number().int().min(1990).max(2200),
    slug,
    description: pair,
    start: date,
    end: date,
    timezone: z
      .string()
      .refine((v) => {
        try {
          new Intl.DateTimeFormat('fr', { timeZone: v });
          return true;
        } catch {
          return false;
        }
      })
      .default('Europe/Brussels'),
    venue: pair,
    address: z.string().max(300).default(''),
    poster: asset,
    logo: asset,
    identity: z
      .object({
        primary: z
          .string()
          .regex(/^#[0-9a-fA-F]{6}$/)
          .default('#42E1DD'),
        secondary: z
          .string()
          .regex(/^#[0-9a-fA-F]{6}$/)
          .default('#52DFAE'),
      })
      .default({ primary: '#42E1DD', secondary: '#52DFAE' }),
    contactEmail: z.union([z.email(), z.literal('')]).default(''),
    discord: url,
    socials: z
      .array(z.object({ label: z.string().max(80), url }))
      .max(10)
      .default([]),
    priceCents: cents,
    currency: z
      .string()
      .regex(/^[A-Z]{3}$/)
      .default('EUR'),
    registrationEnabled: z.boolean().default(false),
    registrationOpen: date,
    registrationClose: date,
    registrationValidation: z.enum(['automatic', 'manual']).default('manual'),
    requiredProfileFields: z
      .array(z.enum(['nickname', 'discord', 'phone']))
      .max(3)
      .default([]),
    invitationTtlHours: z.number().int().min(1).max(168).default(48),
    lftEnabled: z.boolean().default(false),
    visitorConditions: pair.default({ fr: '', en: '' }),
    participationConditions: pair.default({ fr: '', en: '' }),
    minorsConditions: pair.default({ fr: '', en: '' }),
    reception: pair.default({ fr: '', en: '' }),
    food: pair.default({ fr: '', en: '' }),
    lodging: pair.default({ fr: '', en: '' }),
    equipment: pair.default({ fr: '', en: '' }),
    cancellation: pair.default({ fr: '', en: '' }),
    rules: pair.default({ fr: '', en: '' }),
    heroTitle: pair.default({ fr: 'PRESS START.', en: 'PRESS START.' }),
    heroLead: pair.default({ fr: '', en: '' }),
    heroDescription: pair.default({ fr: '', en: '' }),
    freeplayTitle: pair.default({ fr: '', en: '' }),
    freeplayText: pair.default({ fr: '', en: '' }),
    communityTitle: pair.default({ fr: '', en: '' }),
    communityText: pair.default({ fr: '', en: '' }),
  })
  .strict();
export const tournamentInput = z
  .object({
    documents,
    name: z.string().trim().min(1).max(150),
    slug,
    game: z.string().max(100).default(''),
    logo: asset,
    image: asset,
    description: pair,
    format: pair.default({ fr: '', en: '' }),
    rules: pair.default({ fr: '', en: '' }),
    schedule: pair.default({ fr: '', en: '' }),
    rewards: pair.default({ fr: '', en: '' }),
    contacts: pair.default({ fr: '', en: '' }),
    externalLinks: z
      .array(z.object({ label: z.string().max(80), url }))
      .max(10)
      .default([]),
    confirmed: z.boolean().default(false),
    visible: z.boolean().default(true),
    mode: z.enum(['individual', 'duo', 'team']).default('individual'),
    minPlayers: z.number().int().min(1).max(100).default(1),
    maxPlayers: z.number().int().min(1).max(100).default(1),
    substitutes: z.number().int().min(0).max(100).default(0),
    maxEntries: z.number().int().min(1).nullable().default(null),
    registrationEnabled: z.boolean().default(false),
    eventRegistrationRequirement: z.enum(['accepted', 'submitted']).default('accepted'),
    incompatibleTournamentIds: z.array(z.uuid()).max(100).default([]),
    registrationOpen: date,
    registrationClose: date,
    rosterDeadline: date,
    validation: z.enum(['automatic', 'manual']).default('manual'),
    waitingList: z.boolean().default(false),
    eligibility: pair.default({ fr: '', en: '' }),
    replacementConditions: pair.default({ fr: '', en: '' }),
    gameIdentifiers: pair.default({ fr: '', en: '' }),
    proposedFeeCents: cents,
    feeApproved: z.boolean().default(false),
    feeMode: z.enum(['player', 'team']).default('player'),
    substituteFeeCents: cents,
    freeAdmissionIncluded: z.boolean().default(false),
    paymentTerms: pair.default({ fr: '', en: '' }),
  })
  .strict();
export const itemInput = z
  .object({
    documents,
    title: pair,
    description: pair.default({ fr: '', en: '' }),
    blocks,
    key: slug.optional(),
    start: date,
    end: date,
    room: z.string().max(150).default(''),
    category: z.string().max(100).default(''),
    url,
    logo: asset,
    image: asset,
    mediaIds: z.array(z.uuid()).max(100).default([]),
    tierId: z.uuid().nullable().default(null),
    historical: z.boolean().default(false),
    confirmed: z.boolean().default(false),
    ranking: z
      .array(z.object({ place: z.number().int().min(1), name: z.string().max(150) }))
      .max(100)
      .default([]),
  })
  .strict();
export function parseContent(kind: Kind, input: unknown) {
  return (
    kind === 'edition' ? editionInput : kind === 'tournament' ? tournamentInput : itemInput
  ).parse(input) as Record<string, unknown>;
}
export function validateConsistency(
  kind: Kind,
  data: Record<string, unknown>,
  publication = false,
) {
  const d = data as any;
  for (const [a, b] of [
    ['start', 'end'],
    ['registrationOpen', 'registrationClose'],
  ])
    if (d[a] && d[b] && Date.parse(d[b]) <= Date.parse(d[a])) throw Error('INVALID_DATES');
  if (kind === 'tournament') {
    if (
      d.minPlayers > d.maxPlayers ||
      (d.mode === 'individual' && (d.minPlayers !== 1 || d.maxPlayers !== 1)) ||
      (d.mode === 'duo' && d.maxPlayers !== 2)
    )
      throw Error('INVALID_ROSTER');
    if (
      d.rosterDeadline &&
      d.registrationClose &&
      Date.parse(d.rosterDeadline) < Date.parse(d.registrationClose)
    )
      throw Error('INVALID_DATES');
    if (publication && d.proposedFeeCents !== null && !d.feeApproved)
      throw Error('FINANCE_REVIEW_REQUIRED');
  }
  if (publication) {
    if (kind === 'edition' && (!d.start || !d.end || !d.venue.fr || !d.address))
      throw Error('INCOMPLETE_PUBLICATION');
    if (kind === 'schedule' && (!d.start || !d.end)) throw Error('INCOMPLETE_PUBLICATION');
    if (!['edition', 'tournament'].includes(kind) && !d.title.fr.trim())
      throw Error('INCOMPLETE_PUBLICATION');
    if (kind === 'sponsor' && (!d.confirmed || !d.logo || !d.url))
      throw Error('SPONSOR_NOT_CONFIRMED');
  }
}
export function missingTranslations(data: unknown, path = ''): string[] {
  if (!data || typeof data !== 'object') return [];
  if ('fr' in data) {
    const p = data as any;
    return p.fr && !p.en ? [path] : [];
  }
  return Object.entries(data).flatMap(([k, v]) =>
    missingTranslations(v, path ? `${path}.${k}` : k),
  );
}
export const fieldSchema = z
  .object({
    id: z.uuid(),
    type: z.enum([
      'short-text',
      'long-text',
      'number',
      'url',
      'select',
      'multi-select',
      'checkbox',
    ]),
    label: pair,
    description: pair,
    required: z.boolean(),
    order: z.number().int().min(0),
    scope: z.enum(['individual', 'collective']),
    purpose: z.enum(['game-id', 'rank', 'role', 'game-profile', 'preference', 'eligibility']),
    min: z.number().optional(),
    max: z.number().optional(),
    minLength: z.number().int().min(0).max(3000).optional(),
    maxLength: z.number().int().min(1).max(3000).optional(),
    options: z
      .array(z.object({ id: z.string().regex(/^[a-z0-9-]+$/), label: pair }))
      .max(100)
      .default([]),
  })
  .strict();
export const formSchema = z
  .object({ fields: z.array(fieldSchema).max(40) })
  .strict()
  .superRefine((v, ctx) => {
    const ids = new Set<string>();
    const forbidden =
      /\b(password|secret|token|iban|bank|health|medical|naissance|birth|religion|ethnic|politic|sexual|santé|sante|médical|bancaire|nationalité|nationalite|telephone|téléphone|email|adresse)\b|api[\s_-]*key|cle\s+api|mot\s+de\s+passe|carte\s+d.identit/i;
    for (const f of v.fields) {
      if (
        ids.has(f.id) ||
        forbidden.test(
          JSON.stringify([f.label, f.description, f.options])
            .normalize('NFD')
            .replace(/\p{M}/gu, ''),
        ) ||
        !f.label.fr.trim() ||
        (f.min !== undefined && f.max !== undefined && f.min > f.max) ||
        (f.minLength !== undefined && f.maxLength !== undefined && f.minLength > f.maxLength) ||
        (f.type.includes('select') &&
          (!f.options.length || new Set(f.options.map((o) => o.id)).size !== f.options.length)) ||
        (!['number'].includes(f.type) && (f.min !== undefined || f.max !== undefined)) ||
        (!['short-text', 'long-text'].includes(f.type) &&
          (f.minLength !== undefined || f.maxLength !== undefined))
      )
        ctx.addIssue({ code: 'custom', message: 'INVALID_FORM_FIELD' });
      ids.add(f.id);
    }
  });
