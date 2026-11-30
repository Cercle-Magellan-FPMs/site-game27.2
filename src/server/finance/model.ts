import { z } from 'zod';
export const money = z.number().int().min(0).max(100_000_000);
export const signedMoney = z.number().int().min(-100_000_000).max(100_000_000);
export const reason = z.string().trim().min(10).max(500);
const pair = z.object({ fr: z.string().max(4000), en: z.string().max(4000) }).strict();
// ISO 13616 country lengths; mod-97 is calculated incrementally without floating point rounding.
const ibanLengths: Record<string, number> = {
  AL: 28,
  AD: 24,
  AT: 20,
  AZ: 28,
  BH: 22,
  BE: 16,
  BA: 20,
  BR: 29,
  BG: 22,
  CR: 22,
  HR: 21,
  CY: 28,
  CZ: 24,
  DK: 18,
  DO: 28,
  EE: 20,
  FO: 18,
  FI: 18,
  FR: 27,
  GE: 22,
  DE: 22,
  GI: 23,
  GR: 27,
  GL: 18,
  GT: 28,
  HU: 28,
  IS: 26,
  IE: 22,
  IL: 23,
  IT: 27,
  JO: 30,
  KZ: 20,
  XK: 20,
  KW: 30,
  LV: 21,
  LB: 28,
  LI: 21,
  LT: 20,
  LU: 20,
  MT: 31,
  MR: 27,
  MU: 30,
  MD: 24,
  MC: 27,
  ME: 22,
  NL: 18,
  MK: 19,
  NO: 15,
  PK: 24,
  PS: 29,
  PL: 28,
  PT: 25,
  QA: 29,
  RO: 24,
  SM: 27,
  SA: 24,
  RS: 22,
  SK: 24,
  SI: 19,
  ES: 24,
  SE: 24,
  CH: 21,
  TL: 23,
  TN: 24,
  TR: 26,
  UA: 29,
  AE: 23,
  GB: 22,
  VA: 22,
  VG: 24,
};
export function validIban(input: string) {
  const v = input.replace(/\s/g, '').toUpperCase();
  if (!/^[A-Z]{2}\d{2}[A-Z0-9]+$/.test(v) || ibanLengths[v.slice(0, 2)] !== v.length) return false;
  let mod = 0;
  for (const c of v.slice(4) + v.slice(0, 4)) {
    for (const n of /[A-Z]/.test(c) ? String(c.charCodeAt(0) - 55) : c)
      mod = (mod * 10 + Number(n)) % 97;
  }
  return mod === 1;
}
export const paymentConfigInput = z
  .object({
    paymentsEnabled: z.boolean().default(false),
    ticketsEnabled: z.boolean().default(false),
    checkInEnabled: z.boolean().default(false),
    beneficiary: z
      .string()
      .trim()
      .max(70)
      .regex(/^[^\r\n]*$/)
      .default(''),
    iban: z
      .string()
      .transform((v) => v.replace(/\s/g, '').toUpperCase())
      .refine((v) => !v || validIban(v), 'INVALID_IBAN')
      .default(''),
    bic: z
      .string()
      .trim()
      .toUpperCase()
      .refine((v) => !v || /^[A-Z]{6}[A-Z0-9]{2}([A-Z0-9]{3})?$/.test(v), 'INVALID_BIC')
      .default(''),
    methods: z
      .array(z.enum(['bank', 'cash']))
      .max(2)
      .default([]),
    paymentDays: z.number().int().min(1).max(365).nullable().default(null),
    cancellationPolicy: z.enum(['retain', 'release']).nullable().default(null),
    partialPayments: z.boolean().default(false),
    collectivePayments: z.boolean().default(false),
    discountLimitCents: money.default(0),
    allowWaivers: z.boolean().default(false),
    instructions: pair.default({ fr: '', en: '' }),
    refundConditions: pair.default({ fr: '', en: '' }),
    ticketPolicy: z.enum(['paid', 'on_site']).default('paid'),
    latePolicy: z.enum(['block', 'review']).default('review'),
    allowReturns: z.boolean().default(false),
    accessConditionsConfirmed: z.boolean().default(false),
  })
  .strict()
  .superRefine((d, c) => {
    if (d.paymentsEnabled && !d.cancellationPolicy)
      c.addIssue({ code: 'custom', message: 'CANCELLATION_POLICY_REQUIRED' });
    if (
      d.paymentsEnabled &&
      (!d.methods.length || (d.methods.includes('bank') && (!d.iban || !d.beneficiary)))
    )
      c.addIssue({ code: 'custom', message: 'PAYMENT_CONFIG_INCOMPLETE' });
    if (d.ticketPolicy === 'on_site' && !d.methods.includes('cash'))
      c.addIssue({ code: 'custom', message: 'ON_SITE_REQUIRES_CASH' });
  });
export type PaymentConfig = z.infer<typeof paymentConfigInput>;
export function epcPayload(d: {
  iban: string;
  bic: string;
  beneficiary: string;
  amountCents: number;
  reference: string;
  currency: string;
}) {
  if (
    !validIban(d.iban) ||
    d.currency !== 'EUR' ||
    !Number.isInteger(d.amountCents) ||
    d.amountCents < 1 ||
    d.amountCents > 99_999_999_999 ||
    !d.beneficiary ||
    d.beneficiary.length > 70 ||
    d.reference.length > 140 ||
    /[\r\n]/.test(d.beneficiary + d.reference + d.bic)
  )
    throw Error('EPC_UNAVAILABLE');
  // EPC069-12 v3.1, payload version 002, UTF-8, unstructured reference; no trailing empty lines.
  const eea = new Set(
    'AT BE BG HR CY CZ DK EE FI FR DE GR HU IS IE IT LV LI LT LU MT NL NO PL PT RO SK SI ES SE'.split(
      ' ',
    ),
  );
  if (
    (!d.bic && !eea.has(d.iban.slice(0, 2))) ||
    (d.bic && !/^[A-Z]{6}[A-Z0-9]{2}([A-Z0-9]{3})?$/.test(d.bic))
  )
    throw Error('EPC_BIC_REQUIRED');
  const payload = [
    'BCD',
    '002',
    '1',
    'SCT',
    d.bic,
    d.beneficiary,
    d.iban,
    'EUR' + Math.trunc(d.amountCents / 100) + '.' + String(d.amountCents % 100).padStart(2, '0'),
    '',
    '',
    d.reference,
  ].join('\n');
  if (Buffer.byteLength(payload, 'utf8') > 331) throw Error('EPC_TOO_LONG');
  return payload;
}
export function deriveFinancialState(
  due: number,
  allocated: number,
  refunded: number,
  complete = true,
) {
  const net = allocated - refunded;
  return {
    dueCents: due,
    paidCents: allocated,
    refundedCents: refunded,
    netPaidCents: net,
    balanceCents: Math.max(0, due - net),
    overpaidCents: Math.max(0, net - due),
    state: !complete
      ? 'unpriced'
      : refunded > 0
        ? net === 0
          ? 'refunded'
          : 'partially_refunded'
        : net > due
          ? 'overpaid'
          : due === 0
            ? 'not_required'
            : net >= due
              ? 'paid'
              : net > 0
                ? 'partially_paid'
                : 'pending',
  };
}
export function splitTeamCents(total: number, ids: string[]) {
  const sorted = [...ids].sort();
  return sorted.map((id, i) => ({
    userId: id,
    amountCents: Math.floor(total / sorted.length) + (i < total % sorted.length ? 1 : 0),
  }));
}
