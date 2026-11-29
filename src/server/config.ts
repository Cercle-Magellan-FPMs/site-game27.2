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
    publicSignup:
      boolean(process.env.PUBLIC_SIGNUP_ENABLED) &&
      boolean(process.env.REAL_DATA_COLLECTION_ENABLED),
    stagingSignupAllowlist: (process.env.STAGING_SIGNUP_ALLOWLIST || '')
      .split(',')
      .map((email) => email.trim().toLowerCase())
      .filter(Boolean),
    smtpHost: process.env.SMTP_HOST,
    smtpPort: Number(process.env.SMTP_PORT || 1025),
    smtpFrom: process.env.SMTP_FROM || 'GAME <no-reply@game.example.invalid>',
  };
}
export const backendEnabled = () => !!process.env.DATABASE_URL;

export function signupAllowed(email: string, config = backendConfig()) {
  const normalised = email.trim().toLowerCase();
  return config.environment === 'staging'
    ? config.stagingSignupAllowlist.includes(normalised)
    : config.publicSignup;
}
