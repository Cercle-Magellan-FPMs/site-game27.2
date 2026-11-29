import { betterAuth } from 'better-auth';
import { APIError, createAuthMiddleware, getSessionFromCtx } from 'better-auth/api';
import { drizzleAdapter } from '@better-auth/drizzle-adapter';
import { twoFactor } from 'better-auth/plugins';
import { and, eq, gt } from 'drizzle-orm';
import { createHash, randomUUID } from 'node:crypto';
import { z } from 'zod';
import { getDb } from '../db';
import * as s from '../db/schema';
import { baseRoles } from '../db/resource-ids';
import { backendConfig } from '../config';
import { sendMail } from '../notifications/mail';
const names = z.string().trim().min(1).max(80);
const language = (user: unknown) =>
  (user as { language?: string }).language === 'en' ? 'en' : 'fr';
export const tokenHash = (value: string) => createHash('sha256').update(value).digest('hex');
let instance: ReturnType<typeof createAuth> | undefined;
export function createAuth() {
  const config = backendConfig(),
    db = getDb();
  async function verificationMail(
    user: { email: string },
    url: string,
    token: string,
    kind: 'verification' | 'email',
  ) {
    await db
      .insert(s.verification)
      .values({
        id: 'email-' + tokenHash(token),
        identifier: 'email-link:' + tokenHash(token),
        value: 'issued',
        expiresAt: new Date(Date.now() + 3600000),
      })
      .onConflictDoNothing();
    const original = new URL(url);
    const link = new URL('/' + language(user) + '/account/verify/', config.origin);
    link.hash = new URLSearchParams({
      token: original.searchParams.get('token') || token,
    }).toString();
    await sendMail(user.email, language(user), kind, link.toString());
  }
  return betterAuth({
    appName: 'GAME',
    logger: { disabled: true },
    baseURL: config.baseUrl,
    secret: config.authSecret,
    trustedOrigins: [config.origin],
    database: drizzleAdapter(db, { provider: 'pg', schema: s }),
    advanced: {
      useSecureCookies: config.baseUrl.startsWith('https:'),
      cookiePrefix: 'game',
      database: { generateId: () => randomUUID() },
    },
    session: {
      expiresIn: 60 * 60 * 24 * 7,
      updateAge: 60 * 60,
      cookieCache: { enabled: false },
      additionalFields: {
        mfaVerifiedAt: { type: 'date', required: false, input: false, returned: false },
        stepUpAt: { type: 'date', required: false, input: false, returned: false },
      },
    },
    user: {
      additionalFields: {
        firstName: { type: 'string', required: true },
        lastName: { type: 'string', required: true },
        language: { type: 'string', required: false, defaultValue: 'fr' },
        disabledAt: { type: 'date', required: false, input: false, returned: false },
        deletionRequestedAt: { type: 'date', required: false, input: false, returned: false },
      },
      changeEmail: {
        enabled: true,
        updateEmailWithoutVerification: false,
        sendChangeEmailConfirmation: async ({ user, url, token }) =>
          verificationMail(user, url, token, 'email'),
      },
      deleteUser: { enabled: false },
    },
    emailAndPassword: {
      enabled: true,
      minPasswordLength: 12,
      maxPasswordLength: 128,
      requireEmailVerification: true,
      autoSignIn: false,
      revokeSessionsOnPasswordReset: true,
      sendResetPassword: async ({ user, token }) => {
        const link = new URL('/' + language(user) + '/account/reset/', config.origin);
        link.hash = new URLSearchParams({ token }).toString();
        await sendMail(user.email, language(user), 'reset', link.toString());
      },
      onPasswordReset: async ({ user }) => {
        await db
          .update(s.session)
          .set({ mfaVerifiedAt: null, stepUpAt: null })
          .where(eq(s.session.userId, user.id));
        await sendMail(user.email, language(user), 'security');
      },
    },
    emailVerification: {
      sendOnSignUp: true,
      sendOnSignIn: false,
      autoSignInAfterVerification: false,
      expiresIn: 3600,
      sendVerificationEmail: async ({ user, url, token }) =>
        verificationMail(user, url, token, 'verification'),
    },
    rateLimit: {
      enabled: true,
      storage: 'database',
      window: 60,
      max: config.environment === 'test' ? 1000 : 100,
      customRules: {
        '/sign-in/email': { window: 60, max: config.environment === 'test' ? 1000 : 5 },
        '/verify-password': { window: 60, max: 5 },
        '/request-password-reset': { window: 60, max: config.environment === 'test' ? 1000 : 3 },
        '/sign-up/email': { window: 60, max: config.environment === 'test' ? 1000 : 3 },
        '/two-factor/*': { window: 60, max: config.environment === 'test' ? 1000 : 10 },
      },
    },
    plugins: [
      twoFactor({
        issuer: 'GAME',
        skipVerificationOnEnable: false,
        backupCodeOptions: { storeBackupCodes: 'encrypted' },
        twoFactorCookieMaxAge: 300,
      }),
    ],
    databaseHooks: {
      user: {
        create: {
          before: async (user) => {
            if (
              !names.safeParse(user.firstName).success ||
              !names.safeParse(user.lastName).success ||
              !['fr', 'en'].includes(String(user.language))
            )
              throw new APIError('BAD_REQUEST', {
                code: 'INVALID_INPUT',
                message: 'Invalid profile',
              });
            const firstName = names.parse(user.firstName),
              lastName = names.parse(user.lastName);
            return { data: { ...user, firstName, lastName, name: `${firstName} ${lastName}` } };
          },
          after: async (user) => {
            await db.transaction(async (tx) => {
              await tx.insert(s.profile).values({ userId: user.id }).onConflictDoNothing();
              await tx
                .insert(s.roleAssignment)
                .values({ userId: user.id, roleId: baseRoles.user, scope: 'platform' })
                .onConflictDoNothing();
            });
          },
        },
      },
      session: {
        create: {
          before: async (session) => {
            const [user] = await db.select().from(s.user).where(eq(s.user.id, session.userId));
            if (!user || user.disabledAt) return false;
            return { data: { ...session, stepUpAt: new Date(), mfaVerifiedAt: null } };
          },
        },
      },
    },
    hooks: {
      before: createAuthMiddleware(async (ctx) => {
        if (ctx.path === '/verify-email') {
          const h = tokenHash(String(ctx.query?.token || ''));
          const rows = await db
            .delete(s.verification)
            .where(
              and(
                eq(s.verification.identifier, 'email-link:' + h),
                gt(s.verification.expiresAt, new Date()),
              ),
            )
            .returning({ id: s.verification.id });
          if (rows.length !== 1)
            throw new APIError('UNAUTHORIZED', {
              code: 'INVALID_TOKEN',
              message: 'Invalid or expired link',
            });
        }
        if (ctx.path === '/sign-up/email') {
          const email = String(ctx.body?.email || '').toLowerCase();
          if (config.environment === 'staging' || !config.publicSignup) {
            if (!email.endsWith('@example.invalid'))
              throw new APIError('FORBIDDEN', {
                code: 'SIGNUP_RESTRICTED',
                message: 'Registration restricted',
              });
            const invitation = ctx.headers?.get('x-game-invite') || '';
            const result = await db
              .delete(s.verification)
              .where(
                and(
                  eq(s.verification.identifier, 'test-invite:' + email),
                  eq(s.verification.value, tokenHash(invitation)),
                  gt(s.verification.expiresAt, new Date()),
                ),
              )
              .returning({ id: s.verification.id });
            if (!invitation || result.length !== 1)
              throw new APIError('FORBIDDEN', {
                code: 'SIGNUP_RESTRICTED',
                message: 'Registration restricted',
              });
          }
          if (ctx.body?.role || ctx.body?.disabledAt || ctx.body?.twoFactorEnabled)
            throw new APIError('BAD_REQUEST', { code: 'INVALID_INPUT', message: 'Invalid input' });
        }
        if (
          [
            '/change-email',
            '/change-password',
            '/two-factor/disable',
            '/two-factor/generate-backup-codes',
          ].includes(ctx.path)
        ) {
          const current = await getSessionFromCtx(ctx);
          if (current) {
            const [record] = await db
              .select()
              .from(s.session)
              .where(eq(s.session.id, current.session.id));
            if (current.user.twoFactorEnabled && !record?.mfaVerifiedAt)
              throw new APIError('FORBIDDEN', {
                code: 'MFA_REQUIRED',
                message: 'Second factor required',
              });
            if (!record?.stepUpAt || Date.now() - record.stepUpAt.getTime() > 600000)
              throw new APIError('FORBIDDEN', {
                code: 'REAUTHENTICATE',
                message: 'Reauthentication required',
              });
          }
        }
        if (ctx.path === '/two-factor/enable') {
          const current = await getSessionFromCtx(ctx);
          if (current?.user.twoFactorEnabled) {
            const [record] = await db
              .select()
              .from(s.session)
              .where(eq(s.session.id, current.session.id));
            if (!record?.mfaVerifiedAt)
              throw new APIError('FORBIDDEN', {
                code: 'MFA_REQUIRED',
                message: 'Second factor required',
              });
          }
        }
        if (ctx.body?.trustDevice === true)
          throw new APIError('BAD_REQUEST', {
            code: 'TRUST_DEVICE_DISABLED',
            message: 'Trust device disabled',
          });
        if (
          ctx.path === '/change-email' &&
          config.environment === 'staging' &&
          !String(ctx.body?.newEmail).endsWith('@example.invalid')
        )
          throw new APIError('FORBIDDEN', {
            code: 'STAGING_TEST_ONLY',
            message: 'Test accounts only',
          });
        if (ctx.path === '/two-factor/disable') {
          const current = await getSessionFromCtx(ctx);
          const session = current || ctx.context.session;
          if (session) {
            const roles = await db
              .select()
              .from(s.roleAssignment)
              .innerJoin(s.roleDefinition, eq(s.roleAssignment.roleId, s.roleDefinition.id))
              .where(
                and(
                  eq(s.roleAssignment.userId, session.user.id),
                  eq(s.roleDefinition.administrative, true),
                ),
              );
            if (roles.length)
              throw new APIError('FORBIDDEN', {
                code: 'MFA_REQUIRED',
                message: 'Administrative MFA required',
              });
          }
        }
      }),
      after: createAuthMiddleware(async (ctx) => {
        const result = ctx.context.returned as
          { token?: string; user?: { id: string } } | undefined;
        if (
          ['/two-factor/verify-totp', '/two-factor/verify-backup-code'].includes(ctx.path) &&
          result?.token &&
          result.user
        ) {
          const token = ctx.context.newSession?.session.token || result.token;
          await db
            .update(s.session)
            .set({ mfaVerifiedAt: new Date(), stepUpAt: new Date() })
            .where(and(eq(s.session.token, token), eq(s.session.userId, result.user.id)));
        }
        if (
          [
            '/two-factor/enable',
            '/two-factor/disable',
            '/two-factor/generate-backup-codes',
          ].includes(ctx.path) &&
          ctx.context.session &&
          !(ctx.context.returned instanceof APIError)
        ) {
          const outcome = ctx.context.returned as
            { totpURI?: string; backupCodes?: string[]; status?: boolean } | undefined;
          if (outcome?.totpURI || outcome?.backupCodes || outcome?.status)
            try {
              await sendMail(
                ctx.context.session.user.email,
                language(ctx.context.session.user),
                'security',
              );
            } catch {
              console.warn('Security notification delivery unavailable');
            }
        }
        if (
          ctx.path === '/change-password' &&
          !(ctx.context.returned instanceof APIError) &&
          ctx.context.session
        ) {
          await sendMail(
            ctx.context.session.user.email,
            language(ctx.context.session.user),
            'security',
          );
        }
      }),
    },
  });
}
export const getAuth = () => instance ?? (instance = createAuth());
