import * as smtpModule from '../../src/server/notifications/transport';
import { symmetricDecrypt } from 'better-auth/crypto';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { beforeAll, beforeEach, afterAll, afterEach, describe, it, expect, vi } from 'vitest';
import { randomBytes, randomUUID } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { SMTPServer } from 'smtp-server';
import { simpleParser } from 'mailparser';
import { generateSync } from 'otplib';
import { migrate } from 'drizzle-orm/node-postgres/migrator';
import { and, eq, sql } from 'drizzle-orm';
import { getDb, getPool, closePool } from '../../src/server/db';
import * as s from '../../src/server/db/schema';
import { createAuth, tokenHash } from '../../src/server/auth';
import { requireUser } from '../../src/server/auth/context';
import {
  assignRole,
  removeRole,
  authorize,
  ensureTournamentRole,
} from '../../src/server/services/permissions';
import { manageUser } from '../../src/server/services/admin';
import { baseRoles, resourceIds } from '../../src/server/db/resource-ids';
import { ALL as authRoute } from '../../src/pages/api/auth/[...all]';
import { GET as resourceRoute } from '../../src/pages/api/admin/resources/[...resource]';
import { GET as adminRouteGet, POST as adminRoute } from '../../src/pages/api/admin/[action]';
import { POST as accountRoute } from '../../src/pages/api/account/[action]';
const origin = 'http://127.0.0.1:4321';
const password = 'Fictional.Test.Password.2026!';
const mails: { to: string; subject: string; text: string }[] = [];
const smtp = new SMTPServer({
  authOptional: true,
  disabledCommands: ['AUTH', 'STARTTLS'],
  onData(stream, _session, cb) {
    simpleParser(stream)
      .then((m) => {
        mails.push({
          to: Array.isArray(m.to) ? m.to[0].text : m.to?.text || '',
          subject: m.subject || '',
          text: m.text || '',
        });
        cb();
      })
      .catch(cb);
  },
});
class Client {
  cookies = new Map<string, string>();
  headers() {
    return new Headers({
      'Content-Type': 'application/json',
      Origin: origin,
      Cookie: [...this.cookies].map(([k, v]) => k + '=' + v).join('; '),
      'x-forwarded-for': '127.0.0.1',
    });
  }
  async call(path: string, input?: unknown, originOverride?: string) {
    const headers = this.headers();
    if (originOverride) headers.set('Origin', originOverride);
    const request = new Request(origin + '/api/auth/' + path, {
      method: input ? 'POST' : 'GET',
      headers,
      body: input ? JSON.stringify(input) : undefined,
    });
    const response = await authRoute({
      request,
      params: { all: path },
      url: new URL(request.url),
    } as never);
    for (const cookie of response.headers.getSetCookie()) {
      const pair = cookie.split(';')[0];
      const i = pair.indexOf('=');
      if (!pair.slice(i + 1)) this.cookies.delete(pair.slice(0, i));
      else this.cookies.set(pair.slice(0, i), pair.slice(i + 1));
    }
    let data: Record<string, any> = {};
    try {
      data = await response.json();
    } catch {}
    return { status: response.status, data };
  }
  async principal() {
    return requireUser(this.headers());
  }
  async account(action: string, input: unknown) {
    const req = new Request(origin + '/api/account/' + action, {
      method: 'POST',
      headers: this.headers(),
      body: JSON.stringify(input),
    });
    return accountRoute({ request: req, params: { action }, url: new URL(req.url) } as never);
  }
  async admin(action: string, input: unknown) {
    const req = new Request(origin + '/api/admin/' + action, {
      method: 'POST',
      headers: this.headers(),
      body: JSON.stringify(input),
    });
    return adminRoute({ request: req, params: { action }, url: new URL(req.url) } as never);
  }
  async resource(type: string, id: string) {
    const req = new Request(origin + '/api/admin/resources/' + type + '/' + id, {
      headers: this.headers(),
    });
    return resourceRoute({
      request: req,
      params: { resource: type + '/' + id },
      url: new URL(req.url),
    } as never);
  }
}
async function signup(language = 'fr') {
  const c = new Client();
  const email = 'test-' + randomUUID() + '@example.invalid';
  const r = await c.call('sign-up/email', {
    email,
    password,
    confirmPassword: password,
    name: 'Player Test',
    firstName: 'Player',
    lastName: 'Test',
    language,
  });
  expect(r.status).toBe(200);
  return { c, email };
}
function linkToken(email: string, kind: 'verify' | 'reset' = 'verify') {
  const mail = [...mails]
    .reverse()
    .find((m) => m.to.includes(email) && m.text.includes('/account/' + kind + '/'));
  if (!mail) throw new Error('Expected transactional email missing');
  const link = mail.text.match(/http[^\s]+/)?.[0];
  if (!link) throw new Error('Email link missing');
  return new URLSearchParams(new URL(link).hash.slice(1)).get('token')!;
}
async function account() {
  const { c, email } = await signup();
  const result = await c.call('confirm-email', { token: linkToken(email) });
  expect(result.status).toBe(200);
  expect((await c.call('sign-in/email', { email, password })).status).toBe(200);
  return { c, email, p: await c.principal() };
}
async function enableMfa(c: Client) {
  const response = await c.call('two-factor/enable', { password });
  expect(response.status).toBe(200);
  const secret = new URL(response.data.totpURI).searchParams.get('secret')!;
  const code = generateSync({ secret });
  expect((await c.call('two-factor/verify-totp', { code })).status).toBe(200);
  return { secret, backupCodes: response.data.backupCodes as string[] };
}
async function root() {
  const a = await account();
  await getDb()
    .insert(s.roleAssignment)
    .values({ userId: a.p.user.id, roleId: baseRoles.superadmin, scope: 'platform' });
  await enableMfa(a.c);
  return { ...a, p: await a.c.principal() };
}
beforeAll(async () => {
  const databaseUrl = process.env.TEST_DATABASE_URL || process.env.DATABASE_URL;
  if (!databaseUrl || !new URL(databaseUrl).pathname.endsWith('/game_test'))
    throw new Error('An isolated real PostgreSQL database named game_test is required');
  Object.assign(process.env, {
    DATABASE_URL: databaseUrl,
    BETTER_AUTH_SECRET: randomBytes(48).toString('base64url'),
    SMTP_SETTINGS_SECRET: randomBytes(48).toString('base64url'),
    BETTER_AUTH_URL: origin,
    APP_ENV: 'test',
    PUBLIC_SIGNUP_ENABLED: 'true',
    REAL_DATA_COLLECTION_ENABLED: 'true',
    SMTP_HOST: '127.0.0.1',
    SMTP_PORT: '2525',
    SMTP_FROM: 'GAME <test@example.invalid>',
  });
  await new Promise<void>((resolve) => smtp.listen(2525, '127.0.0.1', resolve));
  await migrate(getDb(), { migrationsFolder: 'db/migrations' });
  execFileSync(process.execPath, ['--import', 'tsx', 'scripts/seed.ts'], {
    env: process.env,
    stdio: 'pipe',
  });
});
beforeEach(async () => {
  await getPool().query(
    'TRUNCATE app_user, audit_event, auth_verification, auth_rate_limit CASCADE',
  );
  mails.length = 0;
});
afterEach(() => vi.restoreAllMocks());
afterAll(async () => {
  await new Promise<void>((resolve) => smtp.close(() => resolve()));
  await closePool();
});
describe('native authentication with real PostgreSQL and SMTP', () => {
  it('creates only a standard role, requires verification and consumes each email link once', async () => {
    const a = await signup();
    expect((await a.c.call('sign-in/email', { email: a.email, password })).status).toBe(403);
    const token = linkToken(a.email);
    expect((await a.c.call('confirm-email', { token })).status).toBe(200);
    expect((await a.c.call('confirm-email', { token })).status).toBe(400);
    expect((await a.c.call('sign-in/email', { email: a.email, password })).status).toBe(200);
    const p = await a.c.principal();
    const roles = await getDb()
      .select()
      .from(s.roleAssignment)
      .where(eq(s.roleAssignment.userId, p.user.id));
    expect(roles.every((r) => r.roleId === baseRoles.user)).toBe(true);
    expect(p.user.emailVerified).toBe(true);
  });
  it('rejects privilege injection and wrong origin at HTTP routes', async () => {
    const c = new Client();
    const payload = {
      email: 'injection@example.invalid',
      password,
      confirmPassword: password,
      name: 'Fake',
      firstName: 'Fake',
      lastName: 'Test',
      language: 'fr',
      role: 'superadmin',
    };
    expect((await c.call('sign-up/email', payload)).status).toBe(400);
    expect(
      (
        await c.call(
          'sign-in/email',
          { email: 'none@example.invalid', password },
          'https://evil.example',
        )
      ).status,
    ).toBe(403);
    expect((await getDb().select().from(s.user)).length).toBe(0);
  });
  it('renders English mail and resets passwords with single-use expiring tokens', async () => {
    const a = await signup('en');
    expect(
      mails.some((m) => m.to.includes(a.email) && m.subject === 'Verify your email address'),
    ).toBe(true);
    await a.c.call('confirm-email', { token: linkToken(a.email) });
    await a.c.call('request-password-reset', {
      email: a.email,
      redirectTo: origin + '/en/account/reset/',
    });
    const token = linkToken(a.email, 'reset');
    expect((await a.c.call('reset-password', { token, newPassword: password + '2' })).status).toBe(
      200,
    );
    expect(
      (await a.c.call('reset-password', { token, newPassword: password + '3' })).status,
    ).not.toBe(200);
    await a.c.call('request-password-reset', {
      email: a.email,
      redirectTo: origin + '/en/account/reset/',
    });
    const expired = linkToken(a.email, 'reset');
    await getDb()
      .update(s.verification)
      .set({ expiresAt: new Date(0) })
      .where(sql`${s.verification.identifier} like 'reset-password:%'`);
    expect(
      (await a.c.call('reset-password', { token: expired, newPassword: password + '4' })).status,
    ).not.toBe(200);
  });
  it('updates optional international profile and revokes sessions', async () => {
    const a = await account();
    const r = await a.c.account('profile', {
      firstName: 'Player',
      lastName: 'Fiction',
      language: 'en',
      phone: '0470 12 34 56',
      phoneCountry: 'BE',
      nickname: 'Pixel',
      discord: '',
    });
    expect(r.status).toBe(200);
    const [p] = await getDb().select().from(s.profile).where(eq(s.profile.userId, a.p.user.id));
    expect(p.phone).toBe('+32470123456');
    expect(
      (
        await a.c.account('profile', {
          firstName: 'A',
          lastName: 'B',
          language: 'fr',
          phone: '123',
          phoneCountry: 'BE',
        })
      ).status,
    ).toBe(400);
    expect((await a.c.account('revoke-session', { sessionId: a.p.session.id })).status).toBe(200);
    await expect(a.c.principal()).rejects.toThrow('UNAUTHENTICATED');
  });
  it('changes the password and verifies both addresses before changing email', async () => {
    const a = await account();
    const next = 'changed-' + randomUUID() + '@example.invalid';
    expect((await a.c.call('change-email', { newEmail: next })).status).toBe(200);
    const oldToken = linkToken(a.email);
    expect((await a.c.call('confirm-email', { token: oldToken })).status).toBe(200);
    expect((await a.c.principal()).user.email).toBe(a.email);
    expect((await a.c.call('confirm-email', { token: linkToken(next) })).status).toBe(200);
    expect((await a.c.principal()).user.email).toBe(next);
    expect((await a.c.call('confirm-email', { token: oldToken })).status).toBe(400);
    expect(
      (
        await a.c.call('change-password', {
          currentPassword: password,
          newPassword: password + '2',
          revokeOtherSessions: true,
        })
      ).status,
    ).toBe(200);
    await a.c.call('sign-out', {});
    expect(
      (await a.c.call('sign-in/email', { email: next, password: password + '2' })).status,
    ).toBe(200);
  });
  it('rejects expired email links and CSRF on account APIs', async () => {
    const a = await signup();
    const token = linkToken(a.email);
    await getDb()
      .update(s.verification)
      .set({ expiresAt: new Date(0) })
      .where(eq(s.verification.identifier, 'email-link:' + tokenHash(token)));
    expect((await a.c.call('confirm-email', { token })).status).toBe(400);
    const b = await account();
    const headers = b.c.headers();
    headers.set('Origin', 'https://evil.example');
    const request = new Request(origin + '/api/account/profile', {
      method: 'POST',
      headers,
      body: '{}',
    });
    expect((await accountRoute({ request, params: { action: 'profile' } } as never)).status).toBe(
      403,
    );
  });
  it('opens staging signup to every email address when enabled, with standard roles and captured emails', async () => {
    process.env.APP_ENV = 'staging';
    process.env.BETTER_AUTH_URL = 'https://stage.example.invalid';
    process.env.PUBLIC_SIGNUP_ENABLED = 'false';
    const closed = createAuth();
    const req = (email: string) =>
      new Request('https://stage.example.invalid/api/auth/sign-up/email', {
        method: 'POST',
        headers: { 'content-type': 'application/json', origin: 'https://stage.example.invalid' },
        body: JSON.stringify({
          email,
          password,
          name: 'Player Test',
          firstName: 'Player',
          lastName: 'Test',
          language: 'fr',
        }),
      });
    try {
      expect((await closed.handler(req('closed@example.org'))).status).toBe(403);
      process.env.PUBLIC_SIGNUP_ENABLED = 'true';
      const open = createAuth();
      for (const email of ['anyone@example.org', 'another@example.net']) {
        expect((await open.handler(req(email))).status).toBe(200);
        expect(mails.some((mail) => mail.to.includes(email))).toBe(true);
        const [user] = await getDb().select().from(s.user).where(eq(s.user.email, email));
        const roles = await getDb()
          .select()
          .from(s.roleAssignment)
          .where(eq(s.roleAssignment.userId, user.id));
        expect(roles.map((r) => r.roleId)).toEqual([baseRoles.user]);
      }
    } finally {
      process.env.APP_ENV = 'test';
      process.env.BETTER_AUTH_URL = origin;
      process.env.PUBLIC_SIGNUP_ENABLED = 'true';
    }
  });
  it('enforces native login rate limiting', async () => {
    process.env.APP_ENV = 'staging';
    process.env.BETTER_AUTH_URL = 'https://stage.example.invalid';
    const auth = createAuth();
    process.env.APP_ENV = 'test';
    process.env.BETTER_AUTH_URL = origin;
    let status = 0;
    for (let i = 0; i < 7; i++) {
      const r = await auth.handler(
        new Request('https://stage.example.invalid/api/auth/sign-in/email', {
          method: 'POST',
          headers: {
            'content-type': 'application/json',
            origin: 'https://stage.example.invalid',
            'x-forwarded-for': '192.0.2.99',
          },
          body: JSON.stringify({ email: 'missing@example.invalid', password }),
        }),
      );
      status = r.status;
    }
    expect(status).toBe(429);
  });
  it('limits password reauthentication attempts and accepts deletion requests without claiming deletion', async () => {
    const a = await account();
    for (let i = 0; i < 5; i++) await a.c.account('step-up', { password: 'incorrect' });
    expect((await a.c.account('step-up', { password })).status).toBe(429);
    const b = await account();
    expect((await b.c.account('request-deletion', { confirm: true })).status).toBe(200);
    const [u] = await getDb().select().from(s.user).where(eq(s.user.id, b.p.user.id));
    expect(!!u.deletionRequestedAt && !!u.disabledAt).toBe(true);
    await expect(b.c.principal()).rejects.toThrow();
  });
});
describe('MFA and scoped authorisation services and HTTP routes', () => {
  it('does not let a pre-enrollment session replace an existing second factor', async () => {
    const a = await account();
    const older = new Client();
    await older.call('sign-in/email', { email: a.email, password });
    await enableMfa(a.c);
    expect((await older.call('two-factor/enable', { password })).status).toBe(403);
    expect((await older.call('two-factor/get-totp-uri', { password })).status).toBe(404);
    expect((await older.account('request-deletion', { confirm: true })).status).toBe(403);
  });

  it('denies admin access without an actually verified MFA session', async () => {
    const a = await account();
    await getDb()
      .insert(s.roleAssignment)
      .values({ userId: a.p.user.id, roleId: baseRoles.superadmin, scope: 'platform' });
    await expect(authorize(a.p, 'users.manage')).rejects.toThrow('MFA_REQUIRED');
    expect((await a.c.admin('user', { userId: randomUUID(), action: 'disable' })).status).toBe(403);
    await enableMfa(a.c);
    const p = await a.c.principal();
    expect(!!p.session.mfaVerifiedAt).toBe(true);
    await expect(authorize(p, 'users.manage')).resolves.toBeUndefined();
    await getDb()
      .update(s.session)
      .set({ mfaVerifiedAt: null })
      .where(eq(s.session.id, p.session.id));
    expect((await a.c.admin('user', { userId: randomUUID(), action: 'disable' })).status).toBe(403);
  });
  it('checks MFA again on sign-in, supports single-use recovery codes and blocks disabling administrative MFA', async () => {
    const a = await account();
    await getDb()
      .insert(s.roleAssignment)
      .values({ userId: a.p.user.id, roleId: baseRoles.superadmin, scope: 'platform' });
    const { backupCodes } = await enableMfa(a.c);
    expect((await a.c.call('two-factor/disable', { password })).status).toBe(403);
    await a.c.call('sign-out', {});
    const b = new Client();
    const login = await b.call('sign-in/email', { email: a.email, password });
    expect(login.data.twoFactorRedirect).toBe(true);
    await expect(b.principal()).rejects.toThrow();
    expect((await b.call('two-factor/verify-backup-code', { code: backupCodes[0] })).status).toBe(
      200,
    );
    await expect(authorize(await b.principal(), 'users.manage')).resolves.toBeUndefined();
    await b.call('sign-out', {});
    const c = new Client();
    await c.call('sign-in/email', { email: a.email, password });
    expect(
      (await c.call('two-factor/verify-backup-code', { code: backupCodes[0] })).status,
    ).not.toBe(200);
  });
  it('isolates editions and tournaments even when UUIDs are substituted', async () => {
    const rootUser = await root();
    const resp = await account();
    await enableMfa(resp.c);
    const p = await resp.c.principal();
    const [role] = await getDb()
      .select()
      .from(s.roleDefinition)
      .where(eq(s.roleDefinition.tournamentId, resourceIds['t-lol-27']));
    await assignRole(rootUser.p, {
      userId: p.user.id,
      roleId: role.id,
      editionId: resourceIds['edition-game-27'],
      tournamentId: resourceIds['t-lol-27'],
    });
    expect((await resp.c.resource('tournament', resourceIds['t-lol-27'])).status).toBe(200);
    expect((await resp.c.resource('tournament', resourceIds['t-smash-27'])).status).toBe(403);
    const nextId = randomUUID(),
      tId = randomUUID();
    const [original] = await getDb()
      .select()
      .from(s.edition)
      .where(eq(s.edition.id, resourceIds['edition-game-27']));
    await getDb()
      .insert(s.edition)
      .values({
        ...original,
        id: nextId,
        legacyId: nextId,
        slug: nextId,
        name: 'Fictional edition',
      });
    await getDb().insert(s.tournament).values({
      id: tId,
      editionId: nextId,
      legacyId: tId,
      slug: 'league-of-legends',
      name: 'Fictional tournament',
      confirmed: true,
    });
    await ensureTournamentRole(tId);
    expect((await resp.c.resource('tournament', tId)).status).toBe(403);
    expect((await resp.c.resource('edition', nextId)).status).toBe(403);
    expect(
      (await resp.c.admin('assign-role', { userId: p.user.id, roleId: baseRoles.superadmin }))
        .status,
    ).toBe(403);
    const [assignment] = await getDb()
      .select()
      .from(s.roleAssignment)
      .where(and(eq(s.roleAssignment.userId, p.user.id), eq(s.roleAssignment.roleId, role.id)));
    await removeRole(rootUser.p, assignment.id);
    expect((await resp.c.resource('tournament', resourceIds['t-lol-27'])).status).toBe(403);
  });
  it('lets a committee manage only its own tournament organisers, never committee or platform roles', async () => {
    const r = await root(),
      c = await account(),
      target = await account();
    await enableMfa(c.c);
    await assignRole(r.p, {
      userId: c.p.user.id,
      roleId: baseRoles.comitee,
      editionId: resourceIds['edition-game-27'],
    });
    const p = await c.c.principal();
    await expect(
      assignRole(p, { userId: target.p.user.id, roleId: baseRoles.superadmin }),
    ).rejects.toThrow();
    await expect(
      assignRole(p, {
        userId: target.p.user.id,
        roleId: baseRoles.comitee,
        editionId: resourceIds['edition-game-27'],
      }),
    ).rejects.toThrow();
    const [role] = await getDb()
      .select()
      .from(s.roleDefinition)
      .where(eq(s.roleDefinition.tournamentId, resourceIds['t-smash-27']));
    await expect(
      assignRole(p, {
        userId: target.p.user.id,
        roleId: role.id,
        editionId: resourceIds['edition-game-27'],
        tournamentId: resourceIds['t-smash-27'],
      }),
    ).resolves.toBeTruthy();
    const audit = await getDb()
      .select()
      .from(s.auditEvent)
      .where(eq(s.auditEvent.action, 'permission.granted'));
    expect(audit.length >= 2).toBe(true);
  });
  it('disables accounts and revokes sessions immediately, and audits MFA reset without secrets', async () => {
    const r = await root(),
      a = await account();
    await enableMfa(a.c);
    await manageUser(r.p, a.p.user.id, 'reset-mfa');
    await expect(a.c.principal()).rejects.toThrow();
    const [u] = await getDb().select().from(s.user).where(eq(s.user.id, a.p.user.id));
    expect(u.twoFactorEnabled).toBe(false);
    await a.c.call('sign-in/email', { email: a.email, password });
    await manageUser(r.p, a.p.user.id, 'disable');
    await expect(a.c.principal()).rejects.toThrow();
    expect((await a.c.call('sign-in/email', { email: a.email, password })).status).not.toBe(200);
    const audit = JSON.stringify(await getDb().select().from(s.auditEvent));
    expect(
      audit.includes(password) || audit.includes('totpURI') || audit.includes('backupCodes'),
    ).toBe(false);
  });
  it('initialises the first superadmin using an expiring one-use CLI secret, refuses a second, and still requires MFA', async () => {
    const a = await account();
    const path = join(tmpdir(), 'game-bootstrap-' + randomUUID());
    execFileSync(
      process.execPath,
      ['--import', 'tsx', 'scripts/admin.ts', 'prepare-bootstrap', '--output', path],
      { env: process.env, stdio: 'pipe' },
    );
    execFileSync(
      process.execPath,
      [
        '--import',
        'tsx',
        'scripts/admin.ts',
        'bootstrap',
        '--email',
        a.email,
        '--token-file',
        path,
      ],
      { env: process.env, stdio: 'pipe' },
    );
    await expect(authorize(await a.c.principal(), 'users.manage')).rejects.toThrow('MFA_REQUIRED');
    let rejected = false;
    try {
      execFileSync(
        process.execPath,
        [
          '--import',
          'tsx',
          'scripts/admin.ts',
          'bootstrap',
          '--email',
          a.email,
          '--token-file',
          path,
        ],
        { env: process.env, stdio: 'pipe' },
      );
    } catch {
      rejected = true;
    }
    expect(rejected).toBe(true);
    expect(
      (
        await getDb()
          .select()
          .from(s.verification)
          .where(eq(s.verification.identifier, 'bootstrap-superadmin'))
      ).length,
    ).toBe(0);
  });
});

describe('edition Gmail settings', () => {
  it('allows MFA-verified committee accounts to configure only their edition and never returns or audits the app password', async () => {
    const r = await root(),
      c = await account();
    const editionId = resourceIds['edition-game-27'];
    await assignRole(r.p, { userId: c.p.user.id, roleId: baseRoles.comitee, editionId });
    const data = {
      editionId,
      accountEmail: 'mail@example.org',
      senderName: 'GAME',
      appPassword: 'abcdefghijklmnop',
    };
    expect((await c.c.admin('mail-settings', data)).status).toBe(403);
    await enableMfa(c.c);
    const verify = vi.fn().mockResolvedValue(true),
      sendMail = vi.fn().mockResolvedValue({});
    const transport = vi
      .spyOn(smtpModule, 'gmailTransport')
      .mockReturnValue({ verify, sendMail, close: vi.fn() } as never);
    expect((await c.c.admin('mail-settings', { ...data, editionId: randomUUID() })).status).toBe(
      403,
    );
    expect((await c.c.admin('mail-settings', { ...data, host: 'arbitrary.example' })).status).toBe(
      400,
    );
    expect(transport).not.toHaveBeenCalled();
    expect((await c.c.admin('mail-settings', data)).status).toBe(200);
    const [row] = await getDb()
      .select()
      .from(s.mailConfiguration)
      .where(eq(s.mailConfiguration.editionId, editionId));
    expect(row.passwordCiphertext).not.toContain(data.appPassword);
    expect(
      await symmetricDecrypt({
        key: process.env.SMTP_SETTINGS_SECRET!,
        data: row.passwordCiphertext,
      }),
    ).toBe(data.appPassword);
    const headers = c.c.headers();
    const state = await (
      await adminRouteGet({
        request: new Request(origin + '/api/admin/mail-settings', { headers }),
        params: { action: 'mail-settings' },
        url: new URL(origin + '/api/admin/mail-settings?editionId=' + editionId),
      } as never)
    ).json();
    expect(state.configured).toBe(true);
    expect(JSON.stringify(state)).not.toContain(data.appPassword);
    expect(JSON.stringify(state)).not.toContain('passwordCiphertext');
    expect((await c.c.admin('mail-test', { editionId })).status).toBe(200);
    expect(sendMail.mock.calls[0][0].to).toBe(data.accountEmail);
    const audit = await getDb()
      .select()
      .from(s.auditEvent)
      .where(eq(s.auditEvent.action, 'mail.configured'));
    expect(audit).toHaveLength(1);
    expect(JSON.stringify(audit)).not.toContain(data.appPassword);
    expect(JSON.stringify(audit)).not.toContain(data.accountEmail);
    verify.mockRejectedValue(new Error('SMTP rejected'));
    expect(
      (await c.c.admin('mail-settings', { ...data, appPassword: 'ponmlkjihgfedcba' })).status,
    ).toBe(400);
    const [unchanged] = await getDb()
      .select()
      .from(s.mailConfiguration)
      .where(eq(s.mailConfiguration.editionId, editionId));
    expect(unchanged.passwordCiphertext).toBe(row.passwordCiphertext);
    const [assignment] = await getDb()
      .select()
      .from(s.roleAssignment)
      .where(
        and(
          eq(s.roleAssignment.userId, c.p.user.id),
          eq(s.roleAssignment.roleId, baseRoles.comitee),
        ),
      );
    await removeRole(r.p, assignment.id);
    expect((await c.c.admin('mail-test', { editionId })).status).toBe(403);
  });
});
