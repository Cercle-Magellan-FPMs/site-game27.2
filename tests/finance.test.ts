import { describe, it, expect } from 'vitest';
import {
  validIban,
  epcPayload,
  deriveFinancialState,
  splitTeamCents,
  paymentConfigInput,
} from '../src/server/finance/model';
// Synthetic Belgian account with all-zero BBAN; never used for a real transfer.
function testIban() {
  const bban = '000000000000',
    n = BigInt(bban + '111400');
  return 'BE' + String(98 - Number(n % 97n)).padStart(2, '0') + bban;
}
describe('financial arithmetic and local EPC payload', () => {
  it('validates IBAN checksum, length and rejects modified details', () => {
    expect(validIban(testIban())).toBe(true);
    expect(validIban(testIban().slice(0, -1) + '1')).toBe(false);
    expect(validIban('BE000')).toBe(false);
  });
  it('generates EPC version 002 in the specified field order without personal data', () => {
    const p = epcPayload({
      iban: testIban(),
      bic: '',
      beneficiary: 'Fictional test organizer',
      amountCents: 12345,
      reference: 'GAME-TEST-ONLY',
      currency: 'EUR',
    });
    expect(p.split('\n')).toEqual([
      'BCD',
      '002',
      '1',
      'SCT',
      '',
      'Fictional test organizer',
      testIban(),
      'EUR123.45',
      '',
      '',
      'GAME-TEST-ONLY',
    ]);
    expect(Buffer.byteLength(p)).toBeLessThanOrEqual(331);
  });
  it('refuses unknown currency, zero, fractional amounts and injected lines in EPC', () => {
    const d = {
      iban: testIban(),
      bic: '',
      beneficiary: 'Fictional',
      amountCents: 500,
      reference: 'TEST',
      currency: 'EUR',
    };
    for (const x of [
      { amountCents: 0 },
      { amountCents: 1.5 },
      { currency: 'USD' },
      { reference: 'TEST\nInjected' },
      { iban: 'invalid' },
    ])
      expect(() => epcPayload({ ...d, ...x })).toThrow();
  });
  it('splits a team price once and deterministically distributes remainder cents', () => {
    const parts = splitTeamCents(1001, ['c', 'a', 'b']);
    expect(parts.map((p) => p.amountCents)).toEqual([334, 334, 333]);
    expect(parts.reduce((n, p) => n + p.amountCents, 0)).toBe(1001);
  });
  it('distinguishes unknown price from free and never treats a submitted amount as received funds', () => {
    expect(deriveFinancialState(0, 0, 0, false).state).toBe('unpriced');
    expect(deriveFinancialState(0, 0, 0).state).toBe('not_required');
    expect(deriveFinancialState(500, 0, 0).state).toBe('pending');
  });
  it('derives partial payments, overpayments and refunds exactly in cents', () => {
    expect(deriveFinancialState(1500, 500, 0).balanceCents).toBe(1000);
    expect(deriveFinancialState(1500, 2000, 0).overpaidCents).toBe(500);
    expect(deriveFinancialState(1500, 1500, 500).state).toBe('partially_refunded');
    expect(deriveFinancialState(0, 1500, 1500).state).toBe('refunded');
  });
  it('requires an explicit cancellation policy and valid bank details before activation', () => {
    expect(paymentConfigInput.parse({}).paymentsEnabled).toBe(false);
    expect(() => paymentConfigInput.parse({ paymentsEnabled: true, methods: ['cash'] })).toThrow();
    expect(() =>
      paymentConfigInput.parse({
        paymentsEnabled: true,
        cancellationPolicy: 'release',
        methods: ['bank'],
        iban: 'BE000',
        beneficiary: 'Test',
      }),
    ).toThrow();
  });
});

it('round-trips an opaque admission token through an actual locally rendered QR and ZXing decoder', async () => {
  const QRCode = (await import('qrcode')).default,
    sharp = (await import('sharp')).default;
  const { RGBLuminanceSource, HybridBinarizer, BinaryBitmap, QRCodeReader } =
    await import('@zxing/library');
  const token = 'FictionalOpaqueTokenOnly_NoPersonalData_0123456789';
  const png = await QRCode.toBuffer(token, { errorCorrectionLevel: 'M', margin: 4, width: 256 });
  const { data, info } = await sharp(png).greyscale().raw().toBuffer({ resolveWithObject: true });
  const bitmap = new BinaryBitmap(
    new HybridBinarizer(
      new RGBLuminanceSource(new Uint8ClampedArray(data), info.width, info.height),
    ),
  );
  expect(new QRCodeReader().decode(bitmap).getText()).toBe(token);
});
