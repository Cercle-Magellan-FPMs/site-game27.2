import { z } from 'zod';
const boolean = (v: string | undefined) => v === 'true';
export function backendConfig() {
  const c = z
    .object({
      databaseUrl: z.string().min(1),
      authSecret: z.string().min(32),
      baseUrl: z.url(),
      environment: z.enum(['local', 'test', 'staging', 'production']),
      poolMax: z.coerce.number().int().min(1).max(20),
    })
    .parse({
      databaseUrl: process.env.DATABASE_URL,
      authSecret: process.env.BETTER_AUTH_SECRET,
      baseUrl: process.env.BETTER_AUTH_URL,
      environment: process.env.APP_ENV || 'local',
      poolMax: process.env.DB_POOL_MAX || '5',
    });
  if (['staging', 'production'].includes(c.environment) && !c.baseUrl.startsWith('https://'))
    throw new Error('HTTPS required');
  return {
    ...c,
    origin: new URL(c.baseUrl).origin,
    eventRegistrationsEnabled:
      boolean(process.env.EVENT_REGISTRATIONS_ENABLED) &&
      boolean(process.env.REAL_DATA_COLLECTION_ENABLED),
    publicSignup:
      boolean(process.env.PUBLIC_SIGNUP_ENABLED) &&
      boolean(process.env.REAL_DATA_COLLECTION_ENABLED),
    mailCapture: process.env.SMTP_DELIVERY_MODE === 'capture',
    smtpHost: process.env.SMTP_HOST,
    smtpPort: Number(process.env.SMTP_PORT || 1025),
    smtpFrom: process.env.SMTP_FROM || 'GAME <no-reply@game.example.invalid>',
  };
}
export const backendEnabled = () => !!process.env.DATABASE_URL;
