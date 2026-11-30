// No online provider is activated. Future adapters must verify signed webhook bodies
// before calling idempotent ledger services; external state never grants admission directly.
export interface PaymentProvider {
  readonly name: string;
  createAttempt(input: {
    orderId: string;
    amountCents: number;
    currency: string;
    idempotencyKey: string;
  }): Promise<{ externalReference: string; state: 'pending' | 'failed'; redirectUrl?: string }>;
  verifyWebhook(
    raw: Uint8Array,
    headers: Headers,
  ): Promise<{
    externalReference: string;
    idempotencyKey: string;
    state: 'received' | 'failed' | 'refunded';
    amountCents: number;
    currency: string;
  }>;
}
export const activeOnlineProvider: PaymentProvider | null = null;
