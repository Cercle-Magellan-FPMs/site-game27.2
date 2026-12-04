import * as foodMedia from '../../src/server/catering/media';
import * as foodCatalogue from '../../src/server/catering/catalogue';
import * as foodOrders from '../../src/server/catering/reservations';
import * as foodRead from '../../src/server/catering/read';
import { cateringRole } from '../../src/server/catering/permissions';
import { GET as foodGet, POST as foodPost } from '../../src/pages/api/catering/[action]';
import * as badges from '../../src/server/badges/service';
import { badgeConfig } from '../../src/server/badges/model';
import { renderBadges } from '../../src/server/badges/pdf';
import { POST as badgePost } from '../../src/pages/api/badges/[action]';
import { writeFile as fsWrite } from 'node:fs/promises';
const pdfBin = (name: string) =>
  process.env.PDF_BIN_DIR ? join(process.env.PDF_BIN_DIR, name) : name;
import { userRecord, adminUpdateProfile } from '../../src/server/services/user-record';
import { queryUsers } from '../../src/server/services/user-directory';
import { GET as playersGet } from '../../src/pages/api/players';
import { searchPlayers } from '../../src/server/services/players';
import {
  POST as avatarPost,
  GET as avatarGet,
  DELETE as avatarDelete,
} from '../../src/pages/api/avatar';
import { optimiseAvatar } from '../../src/server/services/avatar';
import * as finance5 from '../../src/server/finance/service';
import * as ticket5 from '../../src/server/finance/ticketing';
import * as read5 from '../../src/server/finance/read';
import { operationalRoles } from '../../src/server/finance/permissions';
import { POST as financePost, GET as financeGet } from '../../src/pages/api/finance/[action]';
import * as events4 from '../../src/server/participation/events';
import * as teams4 from '../../src/server/participation/teams';
import * as entries4 from '../../src/server/participation/entries';
import * as lifecycle4 from '../../src/server/participation/lifecycle';
import * as admin4 from '../../src/server/participation/admin';
import * as read4 from '../../src/server/participation/read';
import * as notifications4 from '../../src/server/participation/notifications';
import {
  GET as participationGet,
  POST as participationPost,
} from '../../src/pages/api/participation/[action]';
import * as cms from '../../src/server/cms/service';
import * as cmsMedia from '../../src/server/cms/media';
import { importCms } from '../../src/server/cms/import';
import { postgresContentRepository as repo } from '../../src/server/cms/repository';
import { GET as cmsGet, POST as cmsPost } from '../../src/pages/api/cms/[action]';
import { GET as mediaGet } from '../../src/pages/media/[id]';
import sharp from 'sharp';
import { mkdtemp, rm } from 'node:fs/promises';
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
import { and, eq, sql, inArray } from 'drizzle-orm';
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
import { manageUser, adminState } from '../../src/server/services/admin';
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
let cmsFolder = '';
beforeAll(async () => {
  cmsFolder = await mkdtemp(join(tmpdir(), 'game-cms-test-'));
  process.env.MEDIA_STORAGE_DIR = cmsFolder;
  process.env.PDF_BIN_DIR = process.env.PDF_BIN_DIR || '/opt/homebrew/bin';
  if (process.env.CI) delete process.env.PDF_BIN_DIR;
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
    'TRUNCATE food_configuration, food_category, food_product, food_slot, app_user, audit_event, auth_verification, auth_rate_limit, cms_resource, cms_route, cms_import, media_asset, media_reference, site_settings, form_version CASCADE',
  );
  await getDb().transaction(importCms);
  mails.length = 0;
});
afterEach(() => vi.restoreAllMocks());
afterAll(async () => {
  await new Promise<void>((resolve) => smtp.close(() => resolve()));
  await closePool();
  if (cmsFolder) await rm(cmsFolder, { recursive: true, force: true });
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
  it('claims usernames concurrently without leaking private identity, and reserves previous names', async () => {
    const a = await account(),
      b = await account();
    const payload = (username: string) => ({
      firstName: 'Fictional',
      lastName: 'Player',
      language: 'fr',
      nickname: 'Shared pseudo',
      username,
      bio: 'A fictional bio',
      discoverable: false,
    });
    const results = await Promise.all([
      a.c.account('profile', payload('Pixel_42')),
      b.c.account('profile', payload('pixel_42')),
    ]);
    expect(results.map((r) => r.status).sort()).toEqual([200, 409]);
    const winner = results[0].status === 200 ? a : b;
    const loser = results[0].status === 200 ? b : a;
    const [before] = await getDb()
      .select()
      .from(s.profile)
      .where(eq(s.profile.userId, winner.p.user.id));
    expect(before).toMatchObject({
      username: 'pixel_42',
      nickname: 'Shared pseudo',
      discoverable: false,
    });
    expect((await winner.c.account('profile', payload('NextPlayer'))).status).toBe(200);
    expect((await loser.c.account('profile', payload('PIXEL_42'))).status).toBe(409);
    expect((await winner.c.account('profile', payload('pixel_42'))).status).toBe(200);
    expect((await winner.c.principal()).user.id).toBe(winner.p.user.id);
    expect((await winner.c.account('profile', payload('admin'))).status).toBe(400);
    expect(
      (await winner.c.account('profile', { ...payload('SomeName'), roles: ['superadmin'] })).status,
    ).toBe(400);
    // Legacy clients omit the optional identity fields without erasing them.
    expect(
      (
        await winner.c.account('profile', {
          firstName: 'Fictional',
          lastName: 'Player',
          language: 'en',
          nickname: 'Preserved nickname',
        })
      ).status,
    ).toBe(200);
    const [after] = await getDb()
      .select()
      .from(s.profile)
      .where(eq(s.profile.userId, winner.p.user.id));
    expect(after).toMatchObject({
      username: 'pixel_42',
      bio: 'A fictional bio',
      discoverable: false,
      nickname: 'Preserved nickname',
    });
    const [audit] = await getDb()
      .select()
      .from(s.auditEvent)
      .where(eq(s.auditEvent.action, 'profile.username-changed'));
    expect(audit.actorId).toBe(winner.p.user.id);
    expect(JSON.stringify(audit)).not.toContain('pixel_42');
  });
  it('keeps abandoned names reserved after account removal', async () => {
    const a = await account(),
      b = await account();
    const input = {
      firstName: 'Fictional',
      lastName: 'Player',
      language: 'fr',
      username: 'RetiredPlayer',
    };
    expect((await a.c.account('profile', input)).status).toBe(200);
    await getDb().delete(s.user).where(eq(s.user.id, a.p.user.id));
    expect((await b.c.account('profile', input)).status).toBe(409);
    const [claim] = await getDb()
      .select()
      .from(s.usernameClaim)
      .where(eq(s.usernameClaim.username, 'retiredplayer'));
    expect(claim.userId).toBeNull();
  });
  it('optimises only raster avatars with square crop and no private metadata', async () => {
    const source = await sharp({
      create: { width: 64, height: 32, channels: 3, background: '#42e1dd' },
    })
      .jpeg()
      .withMetadata({ orientation: 6 })
      .toBuffer();
    const image = await optimiseAvatar(source, { x: 0.5, y: 0.5, zoom: 2 });
    const meta = await sharp(image).metadata();
    expect(meta).toMatchObject({ width: 256, height: 256, format: 'webp' });
    expect(meta.exif).toBeUndefined();
    expect(meta.orientation).toBeUndefined();
    await expect(
      optimiseAvatar(Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"/>'), {
        x: 0,
        y: 0,
        zoom: 1,
      }),
    ).rejects.toThrow('INVALID_FILE');
    await expect(
      optimiseAvatar(Buffer.from('not an image'), { x: 0, y: 0, zoom: 1 }),
    ).rejects.toThrow('INVALID_FILE');
    await expect(optimiseAvatar(source, { x: -1, y: 0, zoom: 1 })).rejects.toThrow();
    const large = await sharp({
      create: { width: 4097, height: 2, channels: 3, background: '#42e1dd' },
    })
      .png()
      .toBuffer();
    await expect(optimiseAvatar(large, { x: 0, y: 0, zoom: 1 })).rejects.toThrow('INVALID_FILE');
  });
  it('lets only the signed-in owner replace/remove avatars without CMS permissions and protects private storage', async () => {
    const a = await account(),
      b = await account();
    const png = await sharp({
      create: { width: 24, height: 32, channels: 3, background: '#52dfae' },
    })
      .png()
      .toBuffer();
    async function upload(actor: typeof a, inject = false, wrongOrigin = false) {
      const form = new FormData();
      form.set('file', new File([new Uint8Array(png)], 'fictional.png', { type: 'image/png' }));
      if (inject) form.set('userId', b.p.user.id);
      const headers = actor.c.headers();
      headers.delete('content-type');
      if (wrongOrigin) headers.set('origin', 'https://invalid.example');
      const request = new Request(origin + '/api/avatar', { method: 'POST', headers, body: form });
      return avatarPost({ request, url: new URL(request.url) } as never);
    }
    expect((await upload(a, true)).status).toBe(400);
    expect((await upload(a, false, true)).status).toBe(403);
    expect((await upload(a)).status).toBe(200);
    const [first] = await getDb().select().from(s.profile).where(eq(s.profile.userId, a.p.user.id));
    const readUrl = origin + '/api/avatar?userId=' + a.p.user.id;
    const read = await avatarGet({
      request: new Request(readUrl, { headers: b.c.headers() }),
      url: new URL(readUrl),
    } as never);
    expect(read.status).toBe(200);
    expect(read.headers.get('Cache-Control')).toContain('no-store');
    expect(
      (await avatarGet({ request: new Request(readUrl), url: new URL(readUrl) } as never)).status,
    ).toBe(401);
    expect((await upload(a)).status).toBe(200);
    const [second] = await getDb()
      .select()
      .from(s.profile)
      .where(eq(s.profile.userId, a.p.user.id));
    expect(first.avatarKey).not.toBe(second.avatarKey);
    await expect(
      import('node:fs/promises').then((fs) => fs.stat(join(cmsFolder, first.avatarKey!))),
    ).rejects.toThrow();
    const deletion = (actor: typeof a, payload: unknown) =>
      avatarDelete({
        request: new Request(origin + '/api/avatar', {
          method: 'DELETE',
          headers: actor.c.headers(),
          body: JSON.stringify(payload),
        }),
      } as never);
    expect((await deletion(b, { userId: a.p.user.id })).status).toBe(400);
    expect((await deletion(b, {})).status).toBe(200);
    expect(
      (await getDb().select().from(s.profile).where(eq(s.profile.userId, a.p.user.id)))[0]
        .avatarKey,
    ).toBe(second.avatarKey);
    expect((await deletion(a, {})).status).toBe(200);
    expect(
      (
        await avatarGet({
          request: new Request(readUrl, { headers: a.c.headers() }),
          url: new URL(readUrl),
        } as never)
      ).status,
    ).toBe(404);
  });
  it('searches shared handles or opted-in nicknames without exposing private identity or enumerating anonymous accounts', async () => {
    const a = await account(),
      b = await account();
    const details = {
      firstName: 'Private',
      lastName: 'LegalName',
      language: 'fr',
      username: 'HiddenPixel',
      nickname: 'Shared Pixel',
      discord: 'discord_find',
      discoverable: false,
    };
    expect((await b.c.account('profile', details)).status).toBe(200);
    expect(await searchPlayers(a.p, 'Shared')).toEqual([]);
    expect(await searchPlayers(a.p, 'discord_find')).toEqual([]);
    expect(await searchPlayers(a.p, '%__')).toEqual([]);
    const exact = await searchPlayers(a.p, '@HIDDENPIXEL');
    expect(exact).toHaveLength(1);
    expect(Object.keys(exact[0]).sort()).toEqual(['avatar', 'id', 'nickname', 'username']);
    expect(exact[0].id).toBe(b.p.user.id);
    expect(JSON.stringify(exact)).not.toContain(b.email);
    expect(JSON.stringify(exact)).not.toContain('LegalName');
    expect((await b.c.account('profile', { ...details, discoverable: true })).status).toBe(200);
    expect((await searchPlayers(a.p, 'Shared')).map((x) => x.id)).toEqual([b.p.user.id]);
    expect((await searchPlayers(a.p, 'discord_find')).map((x) => x.id)).toEqual([b.p.user.id]);
    const url = new URL(origin + '/api/players?q=hiddenpixel');
    expect((await playersGet({ request: new Request(url), url } as never)).status).toBe(401);
    expect(
      (await playersGet({ request: new Request(url, { headers: a.c.headers() }), url } as never))
        .status,
    ).toBe(200);
    await getDb().update(s.user).set({ disabledAt: new Date() }).where(eq(s.user.id, b.p.user.id));
    expect(await searchPlayers(a.p, 'hiddenpixel')).toEqual([]);
    await expect(searchPlayers(b.p, 'hiddenpixel')).rejects.toThrow('UNAUTHENTICATED');
    let limited = false;
    for (let i = 0; i < 31; i++) {
      const response = await playersGet({
        request: new Request(url, { headers: a.c.headers() }),
        url,
      } as never);
      if (response.status === 429) {
        limited = true;
        break;
      }
      expect(response.status).toBe(200);
    }
    expect(limited).toBe(true);
  });
  it('does not combine user-directory scope from one edition with an unrelated role in another', async () => {
    const c = await account();
    await enableMfa(c.c);
    c.p = await c.c.principal();
    const editionId = resourceIds['edition-game-27'],
      otherId = randomUUID(),
      roleId = randomUUID();
    const [existing] = await getDb().select().from(s.edition).where(eq(s.edition.id, editionId));
    await getDb()
      .insert(s.edition)
      .values({ ...existing, id: otherId, legacyId: otherId, slug: 'scope-' + otherId });
    await getDb()
      .insert(s.roleDefinition)
      .values({
        id: roleId,
        name: 'limited-edition-' + roleId,
        scope: 'edition',
        administrative: true,
      });
    await getDb().insert(s.rolePermission).values({ roleId, permissionId: 'tournament.read' });
    await getDb()
      .insert(s.roleAssignment)
      .values([
        { userId: c.p.user.id, roleId: baseRoles.comitee, scope: 'edition', editionId },
        { userId: c.p.user.id, roleId, scope: 'edition', editionId: otherId },
      ]);
    await getDb().insert(s.tournament).values({
      id: randomUUID(),
      editionId: otherId,
      legacyId: randomUUID(),
      slug: 'other-tournament',
      name: 'Other private tournament',
      confirmed: false,
    });
    await getDb()
      .insert(s.auditEvent)
      .values({ actorId: c.p.user.id, action: 'other.private-action', editionId: otherId });
    const state = await adminState(c.p, editionId);
    expect(state.editions.map((e) => e.id)).not.toContain(otherId);
    expect(state.tournaments.some((t) => t.editionId === otherId)).toBe(false);
    expect(state.assignments.some((a) => a.editionId === otherId)).toBe(false);
    expect(state.audit.some((a) => a.editionId === otherId)).toBe(false);
    const response = await c.c.admin('query', { editionId, q: 'Player' });
    expect(response.status).toBe(200);
    const data = await response.json();
    expect(data.editions.some((e: any) => e.id === otherId)).toBe(false);
    expect((await c.c.admin('query', { editionId: otherId, q: 'Player' })).status).toBe(403);
    await expect(adminState(c.p, otherId)).rejects.toThrow('FORBIDDEN');
    // Granting real users.read in B makes it selectable, without mixing B's data into A.
    const [grant] = await getDb()
      .insert(s.roleAssignment)
      .values({
        userId: c.p.user.id,
        roleId: baseRoles.comitee,
        scope: 'edition',
        editionId: otherId,
      })
      .returning();
    const selectedA = await adminState(c.p, editionId);
    expect(selectedA.editions.map((e) => e.id)).toContain(otherId);
    expect(selectedA.assignments.some((a) => a.editionId === otherId)).toBe(false);
    expect(selectedA.audit.some((a) => a.editionId === otherId)).toBe(false);
    const selectedB = await adminState(c.p, otherId);
    expect(selectedB.audit.some((a) => a.action === 'other.private-action')).toBe(true);
    await getDb().delete(s.roleAssignment).where(eq(s.roleAssignment.id, grant.id));
    expect((await c.c.admin('query', { editionId: otherId, q: 'Player' })).status).toBe(403);
    const r = await root();
    const globalA = await adminState(r.p, editionId);
    expect(globalA.assignments.some((a) => a.editionId === otherId)).toBe(false);
    expect(globalA.audit.some((a) => a.editionId === otherId)).toBe(false);
  });
  it('paginates and filters the administrative directory without exposing contacts outside the edition', async () => {
    const r = await root(),
      c = await account(),
      target = await account();
    const editionId = resourceIds['edition-game-27'];
    const fixtures = Array.from({ length: 26 }, (_, i) => ({
      id: randomUUID(),
      name: 'Synthetic Fixture',
      firstName: 'Synthetic',
      lastName: 'Fixture',
      email: 'directory-' + randomUUID() + '@example.invalid',
      emailVerified: false,
      createdAt: new Date('2020-01-01T00:00:00Z'),
      language: 'fr',
      username: 'dir_fixture_' + String(i).padStart(2, '0'),
    }));
    // Metadata-only, unverified records: no fake verification or reusable credential.
    await getDb()
      .insert(s.user)
      .values(fixtures.map(({ username, ...user }) => user));
    await getDb()
      .insert(s.profile)
      .values(
        fixtures.map((u) => ({
          userId: u.id,
          username: u.username,
          nickname: 'Synthetic fixture',
        })),
      );
    await getDb()
      .insert(s.usernameClaim)
      .values(fixtures.map((u) => ({ userId: u.id, username: u.username })));
    const options = {
      q: 'dir_fixture',
      verified: false,
      sort: 'username',
      direction: 'asc',
      pageSize: 25,
    };
    const first = await queryUsers(r.p, options),
      second = await queryUsers(r.p, { ...options, page: 2 });
    expect(first).toMatchObject({ total: 26, pages: 2, page: 1, pageSize: 25 });
    expect(first.rows).toHaveLength(25);
    expect(second.rows).toHaveLength(1);
    expect(first.rows[0].username).toBe('dir_fixture_00');
    expect(second.rows[0].username).toBe('dir_fixture_25');
    expect(new Set([...first.rows, ...second.rows].map((u) => u.id)).size).toBe(26);
    expect(first.rows[0].email).toContain('@example.invalid');
    expect(await queryUsers(r.p, { ...options, page: 99999 })).toMatchObject({
      total: 26,
      rows: [],
    });
    expect((await queryUsers(r.p, { q: 'dir_fixture', verified: true })).total).toBe(0);
    expect((await queryUsers(r.p, { accountType: 'local' })).total).toBe(0);
    await enableMfa(c.c);
    c.p = await c.c.principal();
    const [grant] = await getDb()
      .insert(s.roleAssignment)
      .values({ userId: c.p.user.id, roleId: baseRoles.comitee, scope: 'edition', editionId })
      .returning();
    await getDb()
      .insert(s.roleAssignment)
      .values({ userId: target.p.user.id, roleId: baseRoles.comitee, scope: 'edition', editionId });
    expect(
      (
        await target.c.account('profile', {
          firstName: 'Private',
          lastName: 'LegalName',
          language: 'fr',
          nickname: 'Allowed Player',
          username: 'ScopedPlayer',
        })
      ).status,
    ).toBe(200);
    const scoped = await queryUsers(c.p, { editionId, q: 'ScopedPlayer' });
    expect(scoped.rows).toHaveLength(1);
    expect(scoped.rows[0].id).toBe(target.p.user.id);
    for (const key of [
      'firstName',
      'lastName',
      'email',
      'twoFactorEnabled',
      'lastActivity',
      'avatarKey',
    ])
      expect(key in scoped.rows[0]).toBe(false);
    expect((await queryUsers(c.p, { editionId, q: 'LegalName' })).rows).toEqual([]);
    expect((await queryUsers(c.p, { editionId, q: 'dir_fixture' })).rows).toEqual([]);
    await expect(queryUsers(c.p, { editionId, mfa: true })).rejects.toThrow('FORBIDDEN');
    await expect(queryUsers(c.p, { editionId, sort: 'activity' })).rejects.toThrow('FORBIDDEN');
    await expect(queryUsers(c.p, { editionId: randomUUID() })).rejects.toThrow('FORBIDDEN');
    expect((await c.c.admin('users-query', { editionId, q: 'ScopedPlayer' })).status).toBe(200);
    expect((await target.c.admin('users-query', { editionId })).status).toBe(403); // Administrative session has no verified MFA.
    await getDb().delete(s.roleAssignment).where(eq(s.roleAssignment.id, grant.id));
    expect((await c.c.admin('users-query', { editionId })).status).toBe(403);
  });
  it('isolates every section of the administrative record and provides a public-only assignment view', async () => {
    const r = await root(),
      c = await account(),
      target = await account(),
      external = await account();
    const editionId = resourceIds['edition-game-27'],
      otherId = randomUUID();
    await enableMfa(c.c);
    c.p = await c.c.principal();
    const [existing] = await getDb().select().from(s.edition).where(eq(s.edition.id, editionId));
    await getDb()
      .insert(s.edition)
      .values({ ...existing, id: otherId, legacyId: otherId, slug: 'record-' + otherId });
    await getDb()
      .insert(s.roleAssignment)
      .values([
        { userId: c.p.user.id, roleId: baseRoles.comitee, scope: 'edition', editionId },
        {
          userId: target.p.user.id,
          roleId: baseRoles.comitee,
          scope: 'edition',
          editionId: otherId,
        },
      ]);
    await getDb()
      .insert(s.eventRegistration)
      .values([
        { userId: target.p.user.id, editionId, state: 'accepted' },
        { userId: target.p.user.id, editionId: otherId, state: 'accepted' },
      ]);
    await getDb()
      .insert(s.financialOrder)
      .values([
        { userId: target.p.user.id, editionId, reference: randomUUID(), currency: 'USD' },
        { userId: target.p.user.id, editionId: otherId, reference: randomUUID(), currency: 'EUR' },
      ]);
    for (const id of [editionId, otherId])
      await getDb()
        .insert(s.ticket)
        .values({
          editionId: id,
          userId: target.p.user.id,
          reference: randomUUID(),
          tokenHash: 'sensitive-hash-' + randomUUID(),
          tokenCiphertext: 'sensitive-ciphertext-' + randomUUID(),
        });
    const scoped = await userRecord(c.p, { userId: target.p.user.id, editionId });
    expect(scoped.privateProfile).toBeNull();
    expect(scoped.sessions).toBeNull();
    expect(scoped.accounts).toBeNull();
    expect(scoped.registrations?.map((e) => e.editionId)).toEqual([editionId]);
    expect(scoped.finances?.map((e) => e.editionId)).toEqual([editionId]);
    expect(scoped.finances?.[0].currency).toBe('USD');
    expect(scoped.tickets?.map((e) => e.editionId)).toEqual([editionId]);
    expect(scoped.roles?.some((role) => role.editionId === otherId)).toBe(false);
    expect(
      scoped.roleOptions.some((role) => role.scope === 'platform' || role.name === 'comitee'),
    ).toBe(false);
    const serialized = JSON.stringify(scoped);
    expect(serialized.includes(target.email)).toBe(false);
    expect(serialized.includes('sensitive-')).toBe(false);
    const full = await userRecord(r.p, { userId: target.p.user.id });
    expect(full.privateProfile?.email).toBe(target.email);
    expect(full.finances).toHaveLength(2);
    expect(full.tickets).toHaveLength(2);
    expect(full.sessions?.length).toBeGreaterThan(0);
    expect(JSON.stringify(full).includes('sensitive-')).toBe(false);
    expect((await getDb().select().from(s.financialOrder)).length).toBe(2);
    expect((await getDb().select().from(s.paymentTransaction)).length).toBe(0);
    expect((await getDb().select().from(s.checkInEvent)).length).toBe(0);
    await expect(userRecord(c.p, { userId: external.p.user.id, editionId })).rejects.toThrow(
      'NOT_FOUND',
    );
    const assign = await userRecord(c.p, {
      userId: external.p.user.id,
      editionId,
      intent: 'assignment',
    });
    expect(assign.assignmentOnly).toBe(true);
    expect(assign.capabilities.roles).toBe(true);
    for (const key of [
      'privateProfile',
      'registrations',
      'entries',
      'teams',
      'finances',
      'tickets',
      'attendance',
      'sessions',
      'accounts',
      'audit',
    ] as const)
      expect(assign[key]).toBeNull();
    expect(assign.editions.map((e) => e.id)).toEqual([editionId]);
    await expect(
      userRecord(c.p, { userId: target.p.user.id, editionId: otherId, intent: 'assignment' }),
    ).rejects.toThrow('FORBIDDEN');
    const url = new URL(
      origin +
        '/api/admin/user-record?userId=' +
        external.p.user.id +
        '&editionId=' +
        editionId +
        '&intent=assignment',
    );
    const result = await adminRouteGet({
      request: new Request(url, { headers: c.c.headers() }),
      url,
      params: { action: 'user-record' },
    } as never);
    expect(result.status).toBe(200);
    expect((await result.json()).privateProfile).toBeNull();
    expect(
      (await getDb().select().from(s.auditEvent).where(eq(s.auditEvent.action, 'user.record-read')))
        .length,
    ).toBeGreaterThan(0);
  });
  it('protects administrative profile changes and native reset links with MFA, reauthentication and audit', async () => {
    const r = await root(),
      a = await account();
    const input = {
      firstName: 'Managed',
      lastName: 'Fictional',
      nickname: 'Managed Player',
      username: 'managed_player',
      bio: 'A fixture',
      language: 'en',
      phone: '+1 202 555 0100',
      phoneCountry: 'US',
    };
    await expect(adminUpdateProfile(a.p, a.p.user.id, input)).rejects.toThrow();
    expect(
      (await r.c.admin('user-profile', { ...input, userId: a.p.user.id, twoFactorEnabled: true }))
        .status,
    ).toBe(400);
    expect(
      (await r.c.admin('user-profile', { ...input, userId: a.p.user.id, discoverable: true }))
        .status,
    ).toBe(400);
    await expect(
      adminUpdateProfile(r.p, a.p.user.id, { ...input, discoverable: true }),
    ).rejects.toThrow();
    expect((await a.c.account('profile', { ...input, discoverable: true })).status).toBe(200);
    await getDb()
      .update(s.session)
      .set({ stepUpAt: new Date(0) })
      .where(eq(s.session.id, r.p.session.id));
    expect((await r.c.admin('user-profile', { ...input, userId: a.p.user.id })).status).toBe(403);
    expect((await r.c.account('step-up', { password })).status).toBe(200);
    r.p = await r.c.principal();
    const [before] = await getDb()
      .select()
      .from(s.account)
      .where(and(eq(s.account.userId, a.p.user.id), eq(s.account.providerId, 'credential')));
    expect((await r.c.admin('user-profile', { ...input, userId: a.p.user.id })).status).toBe(200);
    const [user] = await getDb().select().from(s.user).where(eq(s.user.id, a.p.user.id));
    const [profile] = await getDb()
      .select()
      .from(s.profile)
      .where(eq(s.profile.userId, a.p.user.id));
    expect(user).toMatchObject({
      id: a.p.user.id,
      email: a.email,
      emailVerified: true,
      firstName: 'Managed',
      twoFactorEnabled: false,
    });
    expect(profile).toMatchObject({
      username: 'managed_player',
      phone: '+12025550100',
      discoverable: true,
    });
    const [after] = await getDb()
      .select()
      .from(s.account)
      .where(and(eq(s.account.userId, a.p.user.id), eq(s.account.providerId, 'credential')));
    expect(before.password === after.password).toBe(true);
    const [audit] = await getDb()
      .select()
      .from(s.auditEvent)
      .where(eq(s.auditEvent.action, 'admin.user-profile-updated'));
    expect(audit.actorId).toBe(r.p.user.id);
    expect(audit.targetUserId).toBe(a.p.user.id);
    expect(JSON.stringify(audit).includes(a.email)).toBe(false);
    expect((await a.c.admin('user-password-reset', { userId: r.p.user.id })).status).toBe(403);
    const reset = await r.c.admin('user-password-reset', { userId: a.p.user.id });
    expect(reset.status).toBe(200);
    expect(await reset.json()).toEqual({ ok: true });
    expect(mails.some((m) => m.to.includes(a.email) && m.text.includes('/en/account/reset/'))).toBe(
      true,
    );
  });
  it('keeps core role choices available in large catalogues and narrows organisers by edition', async () => {
    const r = await root(),
      target = await account(),
      editionId = resourceIds['edition-game-27'],
      otherId = randomUUID();
    const [existing] = await getDb().select().from(s.edition).where(eq(s.edition.id, editionId));
    await getDb()
      .insert(s.edition)
      .values({ ...existing, id: otherId, legacyId: otherId, slug: 'catalogue-' + otherId });
    const tournaments = Array.from({ length: 510 }, (_, i) => ({
      id: randomUUID(),
      editionId: otherId,
      legacyId: randomUUID(),
      slug: 'catalogue-' + i,
      name: 'Catalogue fixture ' + i,
      confirmed: false,
    }));
    try {
      await getDb().insert(s.tournament).values(tournaments);
      await getDb()
        .insert(s.roleDefinition)
        .values(
          tournaments.map((t, i) => ({
            id: randomUUID(),
            name: 'resp-tournament-catalogue-' + i + '-' + t.id,
            scope: 'tournament' as const,
            tournamentId: t.id,
            administrative: true,
          })),
        );
      const all = await userRecord(r.p, { userId: target.p.user.id });
      expect(all.roleOptionsHasMore).toBe(true);
      expect(all.roleOptions.length).toBe(500);
      expect(all.roleOptions.some((role) => role.id === baseRoles.comitee)).toBe(true);
      const scoped = await userRecord(r.p, { userId: target.p.user.id, editionId });
      expect(
        scoped.roleOptions.every((role) => !role.tournamentId || role.editionId === editionId),
      ).toBe(true);
      expect(scoped.roleOptions.some((role) => role.id === baseRoles.comitee)).toBe(true);
    } finally {
      await getDb()
        .delete(s.roleDefinition)
        .where(
          inArray(
            s.roleDefinition.tournamentId,
            tournaments.map((t) => t.id),
          ),
        );
      await getDb().delete(s.tournament).where(eq(s.tournament.editionId, otherId));
      await getDb().delete(s.edition).where(eq(s.edition.id, otherId));
    }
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

const baseEdition = () => ({
  name: 'Fictional edition',
  year: 2028,
  slug: 'fixture-' + randomUUID(),
  description: { fr: 'Description fictive', en: '' },
  start: '2028-03-03T18:00:00+01:00',
  end: '2028-03-05T17:00:00+01:00',
  timezone: 'Europe/Brussels',
  venue: { fr: 'Salle de test', en: 'Test venue' },
  address: 'Fictional test address',
});
async function cmsHttp(
  c: Client,
  action: string,
  data?: unknown,
  query: Record<string, string> = {},
) {
  const request = new Request(origin + '/api/cms/' + action + '?' + new URLSearchParams(query), {
    method: data ? 'POST' : 'GET',
    headers: c.headers(),
    body: data ? JSON.stringify(data) : undefined,
  });
  return (data ? cmsPost : cmsGet)({
    request,
    params: { action },
    url: new URL(request.url),
  } as never);
}
async function fixtureEdition(actor: Awaited<ReturnType<typeof root>>, published = false) {
  let row = await cms.createResource(actor.p, { kind: 'edition', data: baseEdition() });
  if (published) row = await cms.transition(actor.p, row.id, 'publish', row.revision);
  return row;
}
describe('CMS services and HTTP isolation', () => {
  it('imports once, preserves UUIDs and never overwrites an edit or resurrects a deleted page', async () => {
    const r = await root();
    const [original] = await getDb()
      .select()
      .from(s.cmsResource)
      .where(and(eq(s.cmsResource.kind, 'page'), eq(s.cmsResource.key, 'infos')));
    const changed = await cms.saveResource(
      r.p,
      original.id,
      { ...original.draft, title: { fr: 'Edited in CMS', en: '' } },
      original.revision,
    );
    await getDb().transaction(importCms);
    expect((await cms.resource(r.p, original.id)).draft.title).toEqual({
      fr: 'Edited in CMS',
      en: '',
    });
    await cms.transition(r.p, changed.id, 'delete', changed.revision);
    await getDb().transaction(importCms);
    expect(await repo.getPage('infos', 'fr')).toBeUndefined();
    expect((await repo.getFeaturedEdition())?.id).toBe(resourceIds['edition-game-27']);
    expect(
      (await repo.getTournament(resourceIds['edition-game-27'], 'counter-strike'))?.confirmed,
    ).toBe(false);
  });
  it('publishes snapshots without rebuild, retains old URLs and separates draft edits from public content', async () => {
    const r = await root();
    let e = await fixtureEdition(r);
    expect(await repo.getEdition(String(e.draft.slug))).toBeUndefined();
    e = await cms.transition(r.p, e.id, 'publish', e.revision);
    const old = String(e.draft.slug);
    expect((await repo.getEdition(old))?.name).toBe('Fictional edition');
    e = await cms.saveResource(
      r.p,
      e.id,
      { ...e.draft, name: 'New name', slug: 'changed-' + randomUUID() },
      e.revision,
    );
    expect((await repo.getEdition(old))?.name).toBe('Fictional edition');
    e = await cms.transition(r.p, e.id, 'publish', e.revision);
    expect((await repo.getEdition(old))?.name).toBe('New name');
    const [before] = await getDb().select().from(s.siteSettings);
    await cms.featureEdition(r.p, e.id);
    expect((await repo.getFeaturedEdition())?.id).toBe(e.id);
    expect((await getDb().select().from(s.siteSettings))[0].mailEditionId).toBe(
      before.mailEditionId,
    );
    e = await cms.transition(r.p, e.id, 'archive', e.revision);
    expect((await repo.listArchivedEditions()).some((x) => x.id === e.id)).toBe(true);
  });
  it('requires explicit creation permission and duplicates no permissions, SMTP or results', async () => {
    const r = await root(),
      c = await account();
    await enableMfa(c.c);
    await assignRole(r.p, {
      userId: c.p.user.id,
      roleId: baseRoles.comitee,
      editionId: resourceIds['edition-game-27'],
    });
    const p = await c.c.principal();
    expect((await cmsHttp(c.c, 'create', { kind: 'edition', data: baseEdition() })).status).toBe(
      403,
    );
    await assignRole(r.p, { userId: c.p.user.id, roleId: cms.creatorRole });
    const result = await cms.duplicateEdition(p, resourceIds['edition-game-27'], {
      name: 'Copy',
      slug: 'copy-' + randomUUID(),
      year: 2028,
      include: ['general', 'tournaments', 'forms', 'rules', 'faq', 'schedule'],
    });
    const row = await cms.resource(p, result.id);
    expect(row.state).toBe('draft');
    expect(row.review.length).toBeGreaterThan(0);
    expect(row.draft.start).toBeNull();
    expect(row.draft.priceCents).toBeNull();
    expect(
      await getDb()
        .select()
        .from(s.mailConfiguration)
        .where(eq(s.mailConfiguration.editionId, result.id)),
    ).toHaveLength(0);
    const assignments = await getDb()
      .select()
      .from(s.roleAssignment)
      .where(eq(s.roleAssignment.editionId, result.id));
    expect(assignments).toHaveLength(1);
    expect(assignments[0].userId).toBe(c.p.user.id);
    const ts = await getDb()
      .select()
      .from(s.tournament)
      .where(eq(s.tournament.editionId, result.id));
    expect(ts).toHaveLength(3);
    for (const t of ts) {
      const [role] = await getDb()
        .select()
        .from(s.roleDefinition)
        .where(eq(s.roleDefinition.tournamentId, t.id));
      expect(
        await getDb().select().from(s.roleAssignment).where(eq(s.roleAssignment.roleId, role.id)),
      ).toHaveLength(0);
    }
    expect(
      (await cmsHttp(c.c, 'resource', undefined, { id: (await fixtureEdition(r)).id })).status,
    ).toBe(403);
  });
  it('creates a tournament and role transactionally; organisers can edit only their own scope and cannot approve fees', async () => {
    const r = await root(),
      c = await account();
    await enableMfa(c.c);
    const e = await fixtureEdition(r, true);
    const t = await cms.createResource(r.p, {
      kind: 'tournament',
      editionId: e.id,
      data: {
        name: 'Fixture game',
        slug: 'fixture',
        description: { fr: 'Fictional', en: 'Fictional' },
        mode: 'team',
        minPlayers: 2,
        maxPlayers: 4,
      },
    });
    const [role] = await getDb()
      .select()
      .from(s.roleDefinition)
      .where(eq(s.roleDefinition.tournamentId, t.id));
    expect(role).toBeDefined();
    await assignRole(r.p, {
      userId: c.p.user.id,
      roleId: role.id,
      editionId: e.id,
      tournamentId: t.id,
    });
    expect(
      (
        await cmsHttp(c.c, 'save', {
          id: t.id,
          revision: t.revision,
          data: { ...t.draft, name: 'Changed by organiser' },
        })
      ).status,
    ).toBe(200);
    expect(
      (await cmsHttp(c.c, 'save', { id: resourceIds['t-lol-27'], revision: 1, data: t.draft }))
        .status,
    ).toBe(403);
    expect(
      (await cmsHttp(c.c, 'create', { kind: 'tournament', editionId: e.id, data: t.draft })).status,
    ).toBe(403);
    const current = await cms.resource(await c.c.principal(), t.id);
    expect(
      (
        await cmsHttp(c.c, 'save', {
          id: t.id,
          revision: current.revision,
          data: { ...current.draft, proposedFeeCents: 100, feeApproved: true },
        })
      ).status,
    ).toBe(403);
    const p = await c.c.principal();
    await getDb()
      .update(s.session)
      .set({ mfaVerifiedAt: null })
      .where(eq(s.session.id, p.session.id));
    expect((await cmsHttp(c.c, 'resource', undefined, { id: t.id })).status).toBe(403);
  });
  it('keeps published form versions immutable and rejects unnecessary sensitive fields', async () => {
    const r = await root();
    const tournamentId = resourceIds['t-lol-27'];
    const field = {
      id: randomUUID(),
      type: 'short-text',
      label: { fr: 'Riot ID', en: 'Riot ID' },
      description: { fr: 'Identifiant de jeu', en: 'Game ID' },
      purpose: 'game-id',
      scope: 'individual',
      required: true,
      order: 0,
      options: [],
    };
    const one = await cms.saveForm(r.p, tournamentId, { fields: [field] }, true);
    const two = await cms.saveForm(
      r.p,
      tournamentId,
      { fields: [{ ...field, label: { fr: 'Nouveau libellé', en: '' } }] },
      false,
    );
    expect(two.version).toBe(one.version + 1);
    expect(
      (await cms.getForms(r.p, tournamentId)).find((f) => f.id === one.id)?.definition,
    ).toEqual(one.definition);
    expect(
      (
        await cmsHttp(r.c, 'form-save', {
          tournamentId,
          definition: {
            fields: [{ ...field, label: { fr: 'Mot de passe Steam', en: 'Steam password' } }],
          },
          publish: false,
        })
      ).status,
    ).toBe(400);
  });
  it('validates media bytes, strips metadata, protects drafts and referenced files, and rejects traversal', async () => {
    const r = await root();
    let e = await fixtureEdition(r);
    const png = await sharp({
      create: { width: 20, height: 12, channels: 3, background: '#42e1dd' },
    })
      .png()
      .withMetadata()
      .toBuffer();
    const m = await cmsMedia.uploadMedia(r.p, {
      editionId: e.id,
      alt: { fr: 'Test', en: 'Test' },
      category: 'poster',
      bytes: png,
    });
    expect(m.mime).toBe('image/webp');
    expect(
      (await sharp((await cmsMedia.readMedia(m.id, r.p)).bytes).metadata()).exif,
    ).toBeUndefined();
    await expect(
      cmsMedia.optimiseMedia(Buffer.from('<svg><script>alert(1)</script></svg>')),
    ).rejects.toThrow('INVALID_FILE');
    await expect(cmsMedia.optimiseMedia(Buffer.from('not an image'))).rejects.toThrow(
      'INVALID_FILE',
    );
    await cmsMedia.publishMedia(r.p, m.id, {
      alt: { fr: 'Test', en: 'Test' },
      public: true,
      rightsReference: 'Fictional permission',
    });
    await expect(cmsMedia.readMedia(m.id)).rejects.toThrow('NOT_FOUND');
    e = await cms.saveResource(r.p, e.id, { ...e.draft, poster: '/media/' + m.id }, e.revision);
    e = await cms.transition(r.p, e.id, 'publish', e.revision);
    expect((await cmsMedia.readMedia(m.id)).mime).toBe('image/webp');
    await expect(cmsMedia.deleteMedia(r.p, m.id)).rejects.toThrow('MEDIA_REFERENCED');
    const forbidden = await mediaGet({
      request: new Request(origin + '/media/../../etc/passwd'),
      params: { id: '../../etc/passwd' },
      url: new URL(origin + '/media/x'),
    } as never);
    expect(forbidden.status).toBe(404);
  });
});

describe('CMS publication invariants', () => {
  it('publishes bilingual schedules and configured sponsor tiers while rejecting unconfirmed sponsors', async () => {
    const r = await root(),
      e = await fixtureEdition(r, true);
    let tier = await cms.createResource(r.p, {
      kind: 'sponsor-tier',
      editionId: e.id,
      key: 'test-tier',
      data: { title: { fr: 'Partenaire de test', en: 'Test partner' } },
    });
    tier = await cms.transition(r.p, tier.id, 'publish', tier.revision);
    let sponsor = await cms.createResource(r.p, {
      kind: 'sponsor',
      editionId: e.id,
      key: 'fictional',
      data: {
        title: { fr: 'Fictif', en: 'Fictional' },
        logo: '/images/game-favicon.svg',
        url: 'https://example.invalid',
        tierId: tier.id,
        confirmed: false,
      },
    });
    await expect(cms.transition(r.p, sponsor.id, 'publish', sponsor.revision)).rejects.toThrow(
      'SPONSOR_NOT_CONFIRMED',
    );
    sponsor = await cms.saveResource(
      r.p,
      sponsor.id,
      { ...sponsor.draft, confirmed: true },
      sponsor.revision,
    );
    await cms.transition(r.p, sponsor.id, 'publish', sponsor.revision);
    expect((await repo.items('sponsor', e.id))[0].tierId).toBe(tier.id);
    const schedule = await cms.createResource(r.p, {
      kind: 'schedule',
      editionId: e.id,
      key: 'fixture-slot',
      data: {
        title: { fr: 'Programme fictif', en: 'Fictional schedule' },
        start: '2028-03-03T19:00:00+01:00',
        end: '2028-03-03T20:00:00+01:00',
        room: 'Test room',
      },
    });
    expect(await repo.items('schedule', e.id)).toHaveLength(0);
    await cms.transition(r.p, schedule.id, 'publish', schedule.revision);
    expect((await repo.items('schedule', e.id))[0].title.en).toBe('Fictional schedule');
    expect((await cms.listResources(r.p, e.id, 'schedule', 'fictif', 1, 'published')).total).toBe(
      1,
    );
    expect(
      (await cms.listResources(r.p, e.id, 'schedule', 'fictif', 2, 'published')).rows,
    ).toHaveLength(0);
  });

  it('clones identity into private independent files, preserves the source and restores deleted drafts', async () => {
    const r = await root();
    const sourceId = resourceIds['edition-game-27'];
    const copy = await cms.duplicateEdition(r.p, sourceId, {
      name: 'Private identity copy',
      slug: 'identity-' + randomUUID(),
      year: 2028,
      include: ['general', 'identity'],
    });
    const row = await cms.resource(r.p, copy.id);
    expect(String(row.draft.poster)).toMatch(/^\/media\//);
    const source = await cms.resource(r.p, sourceId);
    expect(row.draft.poster).not.toBe(source.draft.poster);
    const mid = String(row.draft.poster).split('/')[2];
    const [media] = await getDb().select().from(s.mediaAsset).where(eq(s.mediaAsset.id, mid));
    expect(media.public).toBe(false);
    expect(media.approved).toBe(false);
    expect(media.proofId).toBeNull();
    expect((await cmsMedia.readMedia(mid, r.p)).bytes.length).toBeGreaterThan(0);
    await expect(cmsMedia.readMedia(mid)).rejects.toThrow('NOT_FOUND');
    let page = await cms.createResource(r.p, {
      kind: 'page',
      editionId: copy.id,
      key: 'recoverable',
      data: { title: { fr: 'Test', en: '' } },
    });
    page = await cms.transition(r.p, page.id, 'delete', page.revision);
    expect(
      (await cms.listResources(r.p, copy.id, 'page', '', 1, 'deleted')).rows.some(
        (x) => x.id === page.id,
      ),
    ).toBe(true);
    page = await cms.transition(r.p, page.id, 'restore', page.revision);
    expect(page.deletedAt).toBeNull();
    await expect(cms.saveResource(r.p, page.id, page.draft, page.revision - 1)).rejects.toThrow(
      'CONFLICT',
    );
  });
  it('rejects cross-edition proof substitution, invalid CMS origins and modification of published forms in SQL', async () => {
    const r = await root();
    const a = await fixtureEdition(r),
      b = await fixtureEdition(r);
    const bytes = await sharp({
      create: { width: 2, height: 2, channels: 3, background: '#42e1dd' },
    })
      .png()
      .toBuffer();
    const asset = await cmsMedia.uploadMedia(r.p, {
      editionId: a.id,
      alt: { fr: 'Test', en: 'Test' },
      category: 'photo',
      bytes,
    });
    const proof = await cmsMedia.uploadMedia(r.p, {
      editionId: b.id,
      alt: { fr: 'Preuve', en: 'Proof' },
      category: 'proof',
      bytes,
    });
    await expect(
      cmsMedia.publishMedia(r.p, asset.id, {
        alt: { fr: 'Test', en: 'Test' },
        public: true,
        rightsReference: 'Test',
        proofId: proof.id,
      }),
    ).rejects.toThrow();
    const request = new Request(origin + '/api/cms/feature', {
      method: 'POST',
      headers: { ...Object.fromEntries(r.c.headers()), origin: 'https://attacker.invalid' },
      body: JSON.stringify({ id: a.id }),
    });
    expect(
      (
        await cmsPost({
          request,
          params: { action: 'feature' },
          url: new URL(request.url),
        } as never)
      ).status,
    ).toBe(403);
    const t = await cms.createResource(r.p, {
      kind: 'tournament',
      editionId: a.id,
      data: { name: 'Test', slug: 'immutable', description: { fr: 'Test', en: 'Test' } },
    });
    const f = await cms.saveForm(r.p, t.id, { fields: [] }, true);
    await expect(
      getDb()
        .update(s.formVersion)
        .set({ definition: { fields: [] } })
        .where(eq(s.formVersion.id, f.id)),
    ).rejects.toThrow();
  });
});

describe('PDF safety and recovery', () => {
  it('flattens PDF active objects and restores database and media independently', async () => {
    const r = await root();
    const e = await fixtureEdition(r);
    const objects = [
      '<< /Type /Catalog /Pages 2 0 R /OpenAction 5 0 R >>',
      '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
      '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 200 200] /Resources << >> /Contents 4 0 R >>',
      '<< /Length 0 >>\nstream\n\nendstream',
      '<< /S /JavaScript /JS (malicious-marker) >>',
    ];
    let pdf = '%PDF-1.7\n';
    const offsets = [0];
    for (const [i, o] of objects.entries()) {
      offsets.push(Buffer.byteLength(pdf));
      pdf += `${i + 1} 0 obj\n${o}\nendobj\n`;
    }
    const xref = Buffer.byteLength(pdf);
    pdf +=
      `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n` +
      offsets
        .slice(1)
        .map((v) => String(v).padStart(10, '0') + ' 00000 n \n')
        .join('') +
      `trailer\n<< /Root 1 0 R /Size ${objects.length + 1} >>\nstartxref\n${xref}\n%%EOF\n`;
    const asset = await cmsMedia.uploadMedia(r.p, {
      editionId: e.id,
      alt: { fr: 'PDF de test', en: 'Test PDF' },
      category: 'document',
      bytes: Buffer.from(pdf),
    });
    const safe = (await cmsMedia.readMedia(asset.id, r.p)).bytes;
    expect(safe.subarray(0, 5).toString()).toBe('%PDF-');
    expect(safe.toString()).not.toContain('JavaScript');
    expect(safe.toString()).not.toContain('malicious-marker');
    execFileSync(process.execPath, ['--import', 'tsx', 'scripts/test-media-backup.ts'], {
      env: process.env,
      stdio: 'pipe',
    });
    execFileSync(process.execPath, ['--import', 'tsx', 'scripts/test-backup.ts'], {
      env: {
        ...process.env,
        PG_BIN_DIR: process.env.PG_BIN_DIR || '/opt/homebrew/opt/postgresql@18/bin',
        TEST_DATABASE_URL: process.env.DATABASE_URL,
      },
      stdio: 'pipe',
    });
  });
});

async function openEdition4(
  r: Awaited<ReturnType<typeof root>>,
  overrides: Record<string, unknown> = {},
) {
  const row = await cms.createResource(r.p, {
    kind: 'edition',
    data: {
      ...baseEdition(),
      registrationEnabled: true,
      registrationValidation: 'automatic',
      registrationOpen: new Date(Date.now() - 86400000).toISOString(),
      registrationClose: new Date(Date.now() + 86400000).toISOString(),
      rules: { fr: 'Règlement fictif', en: 'Fictional rules' },
      ...overrides,
    },
  });
  return cms.transition(r.p, row.id, 'publish', row.revision);
}
async function openTournament4(
  r: Awaited<ReturnType<typeof root>>,
  e: Awaited<ReturnType<typeof openEdition4>>,
  overrides: Record<string, unknown> = {},
) {
  const row = await cms.createResource(r.p, {
    kind: 'tournament',
    editionId: e.id,
    data: {
      name: 'Fictional game',
      slug: 'game-' + randomUUID(),
      description: { fr: 'Jeu fictif', en: 'Fictional game' },
      confirmed: true,
      visible: true,
      registrationEnabled: true,
      registrationOpen: new Date(Date.now() - 86400000).toISOString(),
      registrationClose: new Date(Date.now() + 86400000).toISOString(),
      validation: 'automatic',
      rules: { fr: 'Règles du jeu', en: 'Game rules' },
      ...overrides,
    },
  });
  return cms.transition(r.p, row.id, 'publish', row.revision);
}
async function registered4(e: Awaited<ReturnType<typeof openEdition4>>) {
  const a = await account();
  await events4.registerEvent(a.p, e.id, true);
  return a;
}
async function solo4(
  a: Awaited<ReturnType<typeof account>>,
  t: Awaited<ReturnType<typeof openTournament4>>,
) {
  const entry = await entries4.createEntry(a.p, t.id);
  await entries4.confirmPlayer(a.p, entry.id, {}, true, true);
  return entry;
}
async function join4(
  cap: Awaited<ReturnType<typeof account>>,
  player: Awaited<ReturnType<typeof account>>,
  teamId: string,
) {
  await teams4.invitePlayer(cap.p, teamId, { playerId: player.p.user.id });
  const [i] = await getDb()
    .select()
    .from(s.teamInvitation)
    .where(
      and(
        eq(s.teamInvitation.teamId, teamId),
        eq(s.teamInvitation.targetUserId, player.p.user.id),
        eq(s.teamInvitation.state, 'pending'),
      ),
    );
  await teams4.answerInvitation(player.p, i.id, 'accept');
  return i;
}
async function participationHttp4(
  c: Client,
  action: string,
  data?: unknown,
  query: Record<string, string> = {},
) {
  const request = new Request(
    origin + '/api/participation/' + action + '?' + new URLSearchParams(query),
    {
      method: data ? 'POST' : 'GET',
      headers: c.headers(),
      body: data ? JSON.stringify(data) : undefined,
    },
  );
  return (data ? participationPost : participationGet)({
    request,
    params: { action },
    url: new URL(request.url),
  } as never);
}
describe('Phase 4 participation, teams and real PostgreSQL concurrency', () => {
  beforeEach(() => {
    process.env.EVENT_REGISTRATIONS_ENABLED = 'true';
    process.env.NOTIFICATION_EMAILS_ENABLED = 'false';
    process.env.NOTIFICATION_WORKER_ENABLED = 'false';
  });
  afterEach(() => {
    process.env.EVENT_REGISTRATIONS_ENABLED = 'false';
  });
  it('keeps account signup independent from two explicit registration activation gates', async () => {
    const r = await root(),
      e = await openEdition4(r),
      a = await account();
    process.env.EVENT_REGISTRATIONS_ENABLED = 'false';
    expect((await read4.publicRegistrationState(e.id)).open).toBe(false);
    expect(
      (await participationHttp4(a.c, 'event-register', { editionId: e.id, acceptRegulation: true }))
        .status,
    ).toBe(409);
    const another = await account();
    expect(another.p.user.emailVerified).toBe(true);
    process.env.EVENT_REGISTRATIONS_ENABLED = 'true';
    let closed = await cms.saveResource(
      r.p,
      e.id,
      { ...e.draft, registrationEnabled: false },
      e.revision,
    );
    closed = await cms.transition(r.p, closed.id, 'publish', closed.revision);
    await expect(events4.registerEvent(a.p, e.id, true)).rejects.toThrow(
      'EVENT_REGISTRATIONS_DISABLED',
    );
  });
  it('registers once without any tournament or global quota and records explicit immutable acceptance', async () => {
    const r = await root(),
      e = await openEdition4(r),
      a = await account();
    await expect(events4.registerEvent(a.p, e.id, false)).rejects.toThrow(
      'REGULATION_ACCEPTANCE_REQUIRED',
    );
    const first = await events4.registerEvent(a.p, e.id, true),
      again = await events4.registerEvent(a.p, e.id, true);
    expect(first.id).toBe(again.id);
    expect(first.state).toBe('accepted');
    expect(await getDb().select().from(s.tournamentEntry)).toHaveLength(0);
    const acceptances = await getDb()
      .select()
      .from(s.regulationAcceptance)
      .where(eq(s.regulationAcceptance.userId, a.p.user.id));
    expect(acceptances).toHaveLength(1);
    await expect(
      getDb()
        .delete(s.regulationAcceptance)
        .where(eq(s.regulationAcceptance.id, acceptances[0].id)),
    ).rejects.toThrow();
  });
  it('requires configured profile fields and reacceptance of changed rules, even after the general window closes', async () => {
    const r = await root(),
      e = await openEdition4(r, { requiredProfileFields: ['phone'] }),
      a = await account();
    await expect(events4.registerEvent(a.p, e.id, true)).rejects.toThrow('PROFILE_INCOMPLETE');
    await a.c.account('profile', {
      firstName: 'Fictional',
      lastName: 'Test',
      phone: '+32470123456',
      phoneCountry: 'BE',
      language: 'fr',
    });
    await events4.registerEvent(a.p, e.id, true);
    let changed = await cms.saveResource(
      r.p,
      e.id,
      {
        ...e.draft,
        rules: { fr: 'Nouveau règlement', en: 'New rules' },
        registrationOpen: new Date(Date.now() - 86400000).toISOString(),
        registrationClose: new Date(Date.now() - 1000).toISOString(),
      },
      e.revision,
    );
    changed = await cms.transition(r.p, changed.id, 'publish', changed.revision);
    const t = await openTournament4(r, changed);
    await expect(entries4.createEntry(a.p, t.id)).rejects.toThrow('EVENT_RULES_CHANGED');
    await events4.registerEvent(a.p, e.id, true);
    expect(await entries4.createEntry(a.p, t.id)).toBeTruthy();
  });
  it('supports manual event decisions without manufacturing acceptance or accessing another edition', async () => {
    const r = await root(),
      e = await openEdition4(r, { registrationValidation: 'manual' }),
      a = await registered4(e),
      other = await openEdition4(r),
      c = await account();
    await enableMfa(c.c);
    const [reg] = await getDb()
      .select()
      .from(s.eventRegistration)
      .where(eq(s.eventRegistration.userId, a.p.user.id));
    expect(reg.state).toBe('pending');
    await assignRole(r.p, { userId: c.p.user.id, roleId: baseRoles.comitee, editionId: other.id });
    expect(
      (
        await participationHttp4(c.c, 'admin-event', {
          id: reg.id,
          action: 'accept',
          reason: 'Fictional decision',
        })
      ).status,
    ).toBe(403);
    await events4.decideEvent(r.p, reg.id, 'accept', 'Verified fictional case');
    expect(
      (
        await getDb()
          .select()
          .from(s.regulationAcceptance)
          .where(eq(s.regulationAcceptance.userId, a.p.user.id))
      ).length,
    ).toBe(1);
  });
  it('binds invitations to their recipient and requires explicit acceptance, refusal, revocation and expiry', async () => {
    const r = await root(),
      e = await openEdition4(r),
      cap = await registered4(e),
      a = await registered4(e),
      wrong = await account();
    const t = await teams4.createTeam(cap.p, e.id, 'Pixels ' + randomUUID().slice(0, 6));
    await teams4.invitePlayer(cap.p, t.id, { playerId: a.p.user.id });
    let [i] = await getDb()
      .select()
      .from(s.teamInvitation)
      .where(eq(s.teamInvitation.teamId, t.id));
    await expect(teams4.answerInvitation(wrong.p, i.id, 'accept')).rejects.toThrow('NOT_FOUND');
    expect((await teams4.teamDetail(cap.p, t.id)).members).toHaveLength(1);
    await teams4.answerInvitation(a.p, i.id, 'decline');
    await expect(teams4.answerInvitation(a.p, i.id, 'accept')).rejects.toThrow('INVITATION_USED');
    await teams4.invitePlayer(cap.p, t.id, { playerId: a.p.user.id });
    [i] = await getDb()
      .select()
      .from(s.teamInvitation)
      .where(and(eq(s.teamInvitation.teamId, t.id), eq(s.teamInvitation.state, 'pending')));
    await getDb()
      .update(s.teamInvitation)
      .set({ expiresAt: new Date(Date.now() - 1000) })
      .where(eq(s.teamInvitation.id, i.id));
    await expect(teams4.answerInvitation(a.p, i.id, 'accept')).rejects.toThrow(
      'INVITATION_EXPIRED',
    );
    await teams4.revokeInvitation(cap.p, i.id);
    const accepted = await join4(cap, a, t.id);
    await expect(teams4.answerInvitation(a.p, accepted.id, 'accept')).rejects.toThrow(
      'INVITATION_USED',
    );
    expect((await teams4.teamDetail(cap.p, t.id)).members).toHaveLength(2);
  });
  it('does not expose email membership through invitation results or captain views', async () => {
    const r = await root(),
      e = await openEdition4(r),
      cap = await registered4(e),
      a = await registered4(e),
      team = await teams4.createTeam(cap.p, e.id, 'Email Team');
    expect(await teams4.invitePlayer(cap.p, team.id, { email: a.email })).toEqual(
      await teams4.invitePlayer(cap.p, team.id, { email: 'unknown@example.invalid' }),
    );
    const detail = await teams4.teamDetail(cap.p, team.id);
    expect(JSON.stringify(detail)).not.toContain(a.email);
    expect(JSON.stringify(detail)).not.toContain('targetEmailHash');
    const inbox = await read4.participantState(a.p);
    expect(inbox.invitations).toHaveLength(1);
    await teams4.answerInvitation(a.p, inbox.invitations[0].id, 'accept');
  });
  it('transfers the captain atomically under competing requests and refuses an unconfirmed captain or captain departure', async () => {
    const r = await root(),
      e = await openEdition4(r),
      cap = await registered4(e),
      a = await registered4(e),
      b = await registered4(e),
      team = await teams4.createTeam(cap.p, e.id, 'Atomic Team');
    await expect(teams4.transferCaptain(cap.p, team.id, a.p.user.id)).rejects.toThrow(
      'TEAM_MEMBERSHIP_REQUIRED',
    );
    await expect(teams4.leaveTeam(cap.p, team.id)).rejects.toThrow('CAPTAIN_TRANSFER_REQUIRED');
    await join4(cap, a, team.id);
    await join4(cap, b, team.id);
    const result = await Promise.allSettled([
      teams4.transferCaptain(cap.p, team.id, a.p.user.id),
      teams4.transferCaptain(cap.p, team.id, b.p.user.id),
    ]);
    expect(result.filter((x) => x.status === 'fulfilled')).toHaveLength(1);
    const current = await teams4.findTeam(getDb(), team.id);
    expect([a.p.user.id, b.p.user.id]).toContain(current.captainUserId);
    await teams4.leaveTeam(cap.p, team.id);
    expect(
      (await teams4.teamDetail(current.captainUserId === a.p.user.id ? a.p : b.p, team.id)).members,
    ).toHaveLength(2);
  });
  it('repairs captain roles on administrative disable, dissolving only when no confirmed replacement exists', async () => {
    const r = await root(),
      e = await openEdition4(r),
      cap = await registered4(e),
      a = await registered4(e),
      solo = await registered4(e),
      t = await teams4.createTeam(cap.p, e.id, 'Captain Recovery'),
      last = await teams4.createTeam(solo.p, e.id, 'Last Captain');
    await join4(cap, a, t.id);
    await manageUser(r.p, cap.p.user.id, 'disable');
    expect((await teams4.findTeam(getDb(), t.id)).captainUserId).toBe(a.p.user.id);
    await manageUser(r.p, solo.p.user.id, 'disable');
    expect((await teams4.findTeam(getDb(), last.id)).state).toBe('dissolved');
  });
  it('requires every selected player, freezes a roster snapshot and never lets the captain see private individual answers', async () => {
    const r = await root(),
      e = await openEdition4(r),
      cap = await registered4(e),
      a = await registered4(e),
      sub = await registered4(e),
      t = await openTournament4(r, e, {
        mode: 'team',
        minPlayers: 2,
        maxPlayers: 2,
        substitutes: 1,
      }),
      team = await teams4.createTeam(cap.p, e.id, 'Private Answers');
    await join4(cap, a, team.id);
    await join4(cap, sub, team.id);
    const individual = randomUUID(),
      collective = randomUUID();
    const field = (id: string, scope: string) => ({
      id,
      scope,
      type: 'short-text',
      label: { fr: 'Stratégie', en: 'Strategy' },
      description: { fr: '', en: '' },
      required: true,
      order: 0,
      purpose: 'game-id',
    });
    await cms.saveForm(
      r.p,
      t.id,
      { fields: [field(individual, 'individual'), field(collective, 'collective')] },
      true,
    );
    const entry = await entries4.createEntry(cap.p, t.id, team.id);
    await entries4.setRoster(cap.p, entry.id, [
      { userId: cap.p.user.id, position: 'starter' },
      { userId: a.p.user.id, position: 'starter' },
      { userId: sub.p.user.id, position: 'substitute' },
    ]);
    expect(JSON.stringify(await admin4.adminEntryDetail(r.p, entry.id))).not.toContain(a.email);
    await entries4.collectiveResponse(cap.p, entry.id, { [collective]: 'Team tactic' });
    await entries4.confirmPlayer(cap.p, entry.id, { [individual]: 'Own answer' }, true, true);
    await expect(entries4.submitEntry(cap.p, entry.id)).rejects.toThrow(
      'PLAYER_CONFIRMATION_REQUIRED',
    );
    await entries4.confirmPlayer(
      a.p,
      entry.id,
      { [individual]: 'private-marker-other-player' },
      true,
      true,
    );
    await entries4.confirmPlayer(
      sub.p,
      entry.id,
      { [individual]: 'Substitute answer' },
      true,
      true,
    );
    const accepted = await entries4.submitEntry(cap.p, entry.id);
    expect(accepted.state).toBe('accepted');
    expect(accepted.snapshot.roster as unknown[]).toHaveLength(3);
    expect(JSON.stringify(await entries4.entryDetail(cap.p, entry.id))).not.toContain(
      'private-marker-other-player',
    );
    expect(JSON.stringify(await admin4.adminEntryDetail(r.p, entry.id))).toContain(
      'private-marker-other-player',
    );
    await teams4.leaveTeam(a.p, team.id);
    expect((await entries4.findEntry(getDb(), entry.id)).snapshot.roster).toEqual(
      accepted.snapshot.roster,
    );
  });
  it('supports solo registration and rejects duplicates and configured incompatibilities without imposing a global tournament limit', async () => {
    const r = await root(),
      e = await openEdition4(r),
      a = await registered4(e),
      t1 = await openTournament4(r, e),
      t2 = await openTournament4(r, e, { incompatibleTournamentIds: [t1.id] }),
      t3 = await openTournament4(r, e);
    const first = await solo4(a, t1);
    await entries4.submitEntry(a.p, first.id);
    expect((await participationHttp4(a.c, 'entry-create', { tournamentId: t1.id })).status).toBe(
      409,
    );
    const incompatible = await entries4.createEntry(a.p, t2.id);
    await expect(entries4.confirmPlayer(a.p, incompatible.id, {}, true, true)).rejects.toThrow(
      'INCOMPATIBLE_TOURNAMENT',
    );
    expect((await entries4.submitEntry(a.p, (await solo4(a, t3)).id)).state).toBe('accepted');
  });
  it('serializes competing last-place submissions on real separate PostgreSQL connections and promotes FIFO deterministically', async () => {
    const r = await root(),
      e = await openEdition4(r),
      t = await openTournament4(r, e, { maxEntries: 1, waitingList: true }),
      a = await registered4(e),
      b = await registered4(e),
      c = await registered4(e);
    const roster = await Promise.all([solo4(a, t), solo4(b, t), solo4(c, t)]);
    const results = await Promise.all(
      roster.map((x, i) => entries4.submitEntry([a, b, c][i].p, x.id)),
    );
    expect(results.filter((x) => x.state === 'accepted')).toHaveLength(1);
    expect(results.filter((x) => x.state === 'waitlisted')).toHaveLength(2);
    const queue = await getDb()
      .select()
      .from(s.tournamentEntry)
      .where(eq(s.tournamentEntry.state, 'waitlisted'))
      .orderBy(s.tournamentEntry.waitlistedAt, s.tournamentEntry.id);
    const accepted = results.find((x) => x.state === 'accepted')!,
      owner = [a, b, c].find((x) => x.p.user.id === accepted.individualUserId)!;
    await entries4.cancelEntry(owner.p, accepted.id);
    expect((await entries4.findEntry(getDb(), queue[0].id)).state).toBe('accepted');
    const [{ count }] = await getDb()
      .select({ count: sql<number>`count(*)::int` })
      .from(s.tournamentEntry)
      .where(eq(s.tournamentEntry.state, 'accepted'));
    expect(count).toBe(1);
  });
  it('keeps manual waitlist promotion subject to approval and handles simultaneous promotions once', async () => {
    const r = await root(),
      e = await openEdition4(r),
      t = await openTournament4(r, e, { maxEntries: 1, waitingList: true, validation: 'manual' }),
      a = await registered4(e),
      b = await registered4(e),
      c = await registered4(e);
    const first = await solo4(a, t);
    await entries4.submitEntry(a.p, first.id);
    await entries4.decideEntry(r.p, first.id, 'accept', 'Fictional approval');
    const second = await solo4(b, t),
      third = await solo4(c, t);
    await entries4.submitEntry(b.p, second.id);
    await entries4.submitEntry(c.p, third.id);
    await entries4.cancelEntry(a.p, first.id);
    expect((await entries4.findEntry(getDb(), second.id)).state).toBe('waitlisted');
    const result = await Promise.allSettled([
      entries4.decideEntry(r.p, second.id, 'promote', 'Manual queue review'),
      entries4.decideEntry(r.p, third.id, 'promote', 'Manual queue review'),
    ]);
    expect(result.filter((r) => r.status === 'fulfilled')).toHaveLength(1);
    expect((await entries4.findEntry(getDb(), second.id)).state).toBe('accepted');
  });
  it('synchronizes quota publication with submissions and prevents reducing below allocated places', async () => {
    const r = await root(),
      e = await openEdition4(r),
      t = await openTournament4(r, e, { maxEntries: 2, waitingList: true }),
      a = await registered4(e),
      b = await registered4(e);
    await entries4.submitEntry(a.p, (await solo4(a, t)).id);
    const second = await solo4(b, t);
    await Promise.allSettled([
      entries4.submitEntry(b.p, second.id),
      (async () => {
        const changed = await cms.saveResource(
          r.p,
          t.id,
          { ...t.draft, maxEntries: 1 },
          t.revision,
        );
        return cms.transition(r.p, changed.id, 'publish', changed.revision);
      })(),
    ]);
    const current = await cms.resource(r.p, t.id),
      count = await getDb()
        .select()
        .from(s.tournamentEntry)
        .where(eq(s.tournamentEntry.state, 'accepted'));
    expect(Number(current.published!.maxEntries)).toBeGreaterThanOrEqual(count.length);
    if (count.length === 2)
      await expect(
        cms.saveResource(r.p, t.id, { ...current.draft, maxEntries: 1 }, current.revision),
      ).rejects.toThrow('QUOTA_BELOW_ACCEPTED');
  });
  it('refuses unconfirmed, unpublished or closed tournament registrations without deleting existing entries', async () => {
    const r = await root(),
      e = await openEdition4(r),
      a = await registered4(e),
      t = await openTournament4(r, e),
      entry = await solo4(a, t);
    await entries4.submitEntry(a.p, entry.id);
    await cms.transition(r.p, t.id, 'withdraw', t.revision);
    expect((await entries4.findEntry(getDb(), entry.id)).state).toBe('accepted');
    expect((await read4.publicRegistrationState(e.id, t.id)).open).toBe(false);
    await expect(entries4.createEntry(a.p, t.id)).rejects.toThrow('REGISTRATION_CLOSED');
    const unconfirmed = await openTournament4(r, e, { confirmed: false });
    await expect(entries4.createEntry(a.p, unconfirmed.id)).rejects.toThrow('REGISTRATION_CLOSED');
    const closed = await openTournament4(r, e, {
      registrationOpen: new Date(Date.now() - 86400000).toISOString(),
      registrationClose: new Date(Date.now() - 1000).toISOString(),
    });
    await expect(entries4.createEntry(a.p, closed.id)).rejects.toThrow('REGISTRATION_CLOSED');
  });
  it('enforces own-scope admin HTTP access, private responses and selected-column CSV export with formula neutralization', async () => {
    const r = await root(),
      e = await openEdition4(r),
      a = await registered4(e),
      t = await openTournament4(r, e),
      other = await openTournament4(r, e),
      entry = await solo4(a, t);
    await entries4.submitEntry(a.p, entry.id);
    const c = await account();
    await enableMfa(c.c);
    const [role] = await getDb()
      .select()
      .from(s.roleDefinition)
      .where(eq(s.roleDefinition.tournamentId, t.id));
    await assignRole(r.p, {
      userId: c.p.user.id,
      roleId: role.id,
      editionId: e.id,
      tournamentId: t.id,
    });
    const response = await participationHttp4(c.c, 'admin-entry', undefined, { id: entry.id });
    expect(response.status).toBe(200);
    expect(JSON.stringify(await response.json())).toContain(a.email);
    const foreign = await registered4(e),
      foreignEntry = await solo4(foreign, other);
    expect(
      (await participationHttp4(c.c, 'admin-entry', undefined, { id: foreignEntry.id })).status,
    ).toBe(403);
    expect(
      (await participationHttp4(c.c, 'admin-query', { editionId: e.id, kind: 'events' })).status,
    ).toBe(403);
    expect((await participationHttp4(foreign.c, 'entry', undefined, { id: entry.id })).status).toBe(
      404,
    );
    await getDb().update(s.user).set({ firstName: '=1+1' }).where(eq(s.user.id, a.p.user.id));
    const csv = await admin4.exportParticipants(await c.c.principal(), e.id, t.id, [
      'firstName',
      'nickname',
    ]);
    expect(csv).toContain('"\'=1+1"');
    expect(csv).not.toContain(a.email);
    await getDb()
      .delete(s.roleAssignment)
      .where(and(eq(s.roleAssignment.userId, c.p.user.id), eq(s.roleAssignment.roleId, role.id)));
    expect((await participationHttp4(c.c, 'admin-entry', undefined, { id: entry.id })).status).toBe(
      403,
    );
  });
  it('persists and deduplicates notification tasks; failed SMTP does not roll back registrations and retries are leased', async () => {
    const r = await root(),
      e = await openEdition4(r),
      a = await registered4(e);
    const [reg] = await getDb()
      .select()
      .from(s.eventRegistration)
      .where(eq(s.eventRegistration.userId, a.p.user.id));
    expect(reg.state).toBe('accepted');
    await getDb().transaction(async (tx) => {
      await notifications4.notify(tx, a.p.user.id, 'actions-required', 'dedup-fixture', {
        editionId: e.id,
      });
      await notifications4.notify(tx, a.p.user.id, 'actions-required', 'dedup-fixture', {
        editionId: e.id,
      });
    });
    expect(
      await getDb()
        .select()
        .from(s.notification)
        .where(eq(s.notification.dedupKey, 'dedup-fixture')),
    ).toHaveLength(1);
    await notifications4.processNotificationBatch({
      deliver: async () => {
        throw Error('Simulated SMTP failure');
      },
    });
    expect(
      (
        await getDb().select().from(s.eventRegistration).where(eq(s.eventRegistration.id, reg.id))
      )[0].state,
    ).toBe('accepted');
    const queued = await getDb().select().from(s.notificationOutbox);
    expect(queued.every((x) => x.state === 'pending' && x.attempts === 1)).toBe(true);
    let delivered = 0;
    const deliver = async () => {
      delivered++;
    };
    const now = new Date(Date.now() + 60000);
    await Promise.all([
      notifications4.processNotificationBatch({ deliver, limit: 1, now }),
      notifications4.processNotificationBatch({ deliver, limit: 1, now }),
    ]);
    expect(delivered).toBe(2);
    expect(
      (await getDb().select().from(s.notificationOutbox)).every((x) => x.state === 'sent'),
    ).toBe(true);
  });
  it('checks origins on participation routes and rejects fake confirmations of somebody else', async () => {
    const r = await root(),
      e = await openEdition4(r),
      a = await registered4(e),
      b = await registered4(e),
      t = await openTournament4(r, e),
      entry = await solo4(a, t);
    expect(
      (
        await participationHttp4(b.c, 'entry-confirm', {
          id: entry.id,
          answers: {},
          acceptRegulation: true,
          eligibilityConfirmed: true,
        })
      ).status,
    ).toBe(404);
    const request = new Request(origin + '/api/participation/team-create', {
      method: 'POST',
      headers: { ...Object.fromEntries(a.c.headers()), origin: 'https://attacker.invalid' },
      body: JSON.stringify({ editionId: e.id, name: 'Forbidden team' }),
    });
    expect(
      (
        await participationPost({
          request,
          params: { action: 'team-create' },
          url: new URL(request.url),
        } as never)
      ).status,
    ).toBe(403);
  });
});

describe('Phase 4 locked rosters, version upgrades and account lifecycle', () => {
  beforeEach(() => {
    process.env.EVENT_REGISTRATIONS_ENABLED = 'true';
    process.env.NOTIFICATION_EMAILS_ENABLED = 'false';
    process.env.NOTIFICATION_WORKER_ENABLED = 'false';
  });
  afterEach(() => {
    process.env.EVENT_REGISTRATIONS_ENABLED = 'false';
  });
  it('uses distinct PostgreSQL backends for concurrent operations', async () => {
    const result = await Promise.all(
      [1, 2, 3].map(() => getPool().query('select pg_backend_pid() as pid,pg_sleep(0.05)')),
    );
    expect(new Set(result.map((r) => r.rows[0].pid)).size).toBeGreaterThan(1);
  });
  it('requires a justified admin exception after roster lock and still leaves new players unconfirmed', async () => {
    const r = await root(),
      e = await openEdition4(r),
      cap = await registered4(e),
      a = await registered4(e),
      b = await registered4(e),
      t = await openTournament4(r, e, { mode: 'team', minPlayers: 2, maxPlayers: 2 }),
      team = await teams4.createTeam(cap.p, e.id, 'Locked Team');
    await join4(cap, a, team.id);
    await join4(cap, b, team.id);
    const entry = await entries4.createEntry(cap.p, t.id, team.id);
    await entries4.setRoster(cap.p, entry.id, [
      { userId: cap.p.user.id, position: 'starter' },
      { userId: a.p.user.id, position: 'starter' },
    ]);
    await entries4.confirmPlayer(cap.p, entry.id, {}, true, true);
    await entries4.confirmPlayer(a.p, entry.id, {}, true, true);
    await entries4.submitEntry(cap.p, entry.id);
    const closed = await cms.saveResource(
      r.p,
      t.id,
      {
        ...t.draft,
        registrationOpen: new Date(Date.now() - 86400000).toISOString(),
        registrationClose: new Date(Date.now() - 3600000).toISOString(),
        rosterDeadline: new Date(Date.now() - 1000).toISOString(),
      },
      t.revision,
    );
    await cms.transition(r.p, closed.id, 'publish', closed.revision);
    const roster = [
      { userId: cap.p.user.id, position: 'starter' },
      { userId: b.p.user.id, position: 'starter' },
    ];
    await expect(
      entries4.setRoster(cap.p, entry.id, roster, { acknowledgePlaceRelease: true }),
    ).rejects.toThrow('ROSTER_LOCKED');
    await entries4.setRoster(r.p, entry.id, roster, {
      administrative: true,
      reason: 'Fictional exceptional replacement',
      acknowledgePlaceRelease: true,
    });
    const [newPlayer] = await getDb()
      .select()
      .from(s.entryPlayer)
      .where(and(eq(s.entryPlayer.entryId, entry.id), eq(s.entryPlayer.userId, b.p.user.id)));
    expect(newPlayer.confirmedAt).toBeNull();
    await expect(entries4.submitEntry(cap.p, entry.id)).rejects.toThrow(
      'PLAYER_CONFIRMATION_REQUIRED',
    );
    await entries4.confirmPlayer(b.p, entry.id, {}, true, true);
    expect((await entries4.submitEntry(cap.p, entry.id)).state).toBe('accepted');
  });
  it('allows a non-playing captain to manage a roster without fabricating their GAME registration', async () => {
    const r = await root(),
      e = await openEdition4(r),
      cap = await account(),
      a = await registered4(e),
      t = await openTournament4(r, e, { mode: 'team', minPlayers: 1, maxPlayers: 1 }),
      team = await teams4.createTeam(cap.p, e.id, 'Non Playing Captain');
    await join4(cap, a, team.id);
    const entry = await entries4.createEntry(cap.p, t.id, team.id);
    await entries4.setRoster(cap.p, entry.id, [{ userId: a.p.user.id, position: 'starter' }]);
    await entries4.confirmPlayer(a.p, entry.id, {}, true, true);
    expect((await entries4.submitEntry(cap.p, entry.id)).state).toBe('accepted');
    expect(
      await getDb()
        .select()
        .from(s.eventRegistration)
        .where(eq(s.eventRegistration.userId, cap.p.user.id)),
    ).toHaveLength(0);
  });
  it('requires reaccepting new tournament rules after lock without allowing a silent change to private answers', async () => {
    const r = await root(),
      e = await openEdition4(r),
      a = await registered4(e),
      t = await openTournament4(r, e),
      fieldId = randomUUID();
    await cms.saveForm(
      r.p,
      t.id,
      {
        fields: [
          {
            id: fieldId,
            type: 'short-text',
            scope: 'individual',
            label: { fr: 'Pseudo en jeu', en: 'Game ID' },
            description: { fr: '', en: '' },
            required: true,
            order: 0,
            purpose: 'game-id',
          },
        ],
      },
      true,
    );
    const entry = await entries4.createEntry(a.p, t.id);
    await entries4.confirmPlayer(a.p, entry.id, { [fieldId]: 'Original' }, true, true);
    await entries4.submitEntry(a.p, entry.id);
    const changed = await cms.saveResource(
      r.p,
      t.id,
      {
        ...t.draft,
        rules: { fr: 'Nouveau règlement', en: 'Updated rules' },
        registrationOpen: new Date(Date.now() - 86400000).toISOString(),
        registrationClose: new Date(Date.now() - 3600000).toISOString(),
        rosterDeadline: new Date(Date.now() - 1000).toISOString(),
      },
      t.revision,
    );
    await cms.transition(r.p, changed.id, 'publish', changed.revision);
    expect((await entries4.entryDetail(a.p, entry.id)).ownRulesCurrent).toBe(false);
    await expect(
      entries4.confirmPlayer(a.p, entry.id, { [fieldId]: 'Changed' }, true, true),
    ).rejects.toThrow('ROSTER_LOCKED');
    await entries4.confirmPlayer(a.p, entry.id, { [fieldId]: 'Original' }, true, true);
    expect((await entries4.entryDetail(a.p, entry.id)).ownRulesCurrent).toBe(true);
    await expect(
      entries4.confirmPlayer(a.p, entry.id, { [fieldId]: 'Changed' }, true, true),
    ).rejects.toThrow('ROSTER_LOCKED');
  });
  it('pins responses to their published version and requires explicit personal updates for a new version', async () => {
    const r = await root(),
      e = await openEdition4(r),
      a = await registered4(e),
      t = await openTournament4(r, e),
      oldId = randomUUID(),
      newId = randomUUID();
    const field = (id: string) => ({
      id,
      type: 'short-text',
      scope: 'individual',
      label: { fr: 'Riot ID', en: 'Riot ID' },
      description: { fr: '', en: '' },
      required: true,
      order: 0,
      purpose: 'game-id',
    });
    const v1 = await cms.saveForm(r.p, t.id, { fields: [field(oldId)] }, true),
      entry = await entries4.createEntry(a.p, t.id);
    await entries4.confirmPlayer(a.p, entry.id, { [oldId]: 'Original value' }, true, true);
    await entries4.submitEntry(a.p, entry.id);
    const v2 = await cms.saveForm(r.p, t.id, { fields: [field(newId)] }, true);
    expect((await entries4.findEntry(getDb(), entry.id)).formVersionId).toBe(v1.id);
    await entries4.requestFormUpdate(r.p, entry.id, v2.id, 'New identifier needs explicit review');
    await expect(
      entries4.confirmPlayer(a.p, entry.id, { [oldId]: 'Not reinterpreted' }, true, true),
    ).rejects.toThrow();
    await entries4.confirmPlayer(a.p, entry.id, { [newId]: 'New value' }, true, true);
    await entries4.submitEntry(a.p, entry.id);
    const responses = await getDb()
      .select()
      .from(s.formResponse)
      .where(eq(s.formResponse.entryId, entry.id));
    expect(responses).toHaveLength(2);
    expect(
      responses.some((x) => x.formVersionId === v1.id && x.answers[oldId] === 'Original value'),
    ).toBe(true);
  });
  it('requires acknowledgement before dissolving a registered team and preserves cancelled entry history', async () => {
    const r = await root(),
      e = await openEdition4(r),
      cap = await registered4(e),
      t = await openTournament4(r, e, { mode: 'team', minPlayers: 1, maxPlayers: 1 }),
      team = await teams4.createTeam(cap.p, e.id, 'Dissolve Team'),
      entry = await entries4.createEntry(cap.p, t.id, team.id);
    await entries4.setRoster(cap.p, entry.id, [{ userId: cap.p.user.id, position: 'starter' }]);
    await entries4.confirmPlayer(cap.p, entry.id, {}, true, true);
    await entries4.submitEntry(cap.p, entry.id);
    await expect(lifecycle4.dissolveTeam(cap.p, team.id, false)).rejects.toThrow(
      'CANCEL_ENTRIES_ACKNOWLEDGEMENT_REQUIRED',
    );
    await lifecycle4.dissolveTeam(cap.p, team.id, true);
    expect((await entries4.findEntry(getDb(), entry.id)).state).toBe('cancelled');
    expect((await teams4.findTeam(getDb(), team.id)).state).toBe('dissolved');
    expect(
      (
        await getDb()
          .select()
          .from(s.registrationHistory)
          .where(eq(s.registrationHistory.entryId, entry.id))
      ).length,
    ).toBeGreaterThan(0);
  });
  it('handles a deletion request from the last captain without purging accounts or leaving an active orphan team', async () => {
    const r = await root(),
      e = await openEdition4(r),
      a = await registered4(e),
      team = await teams4.createTeam(a.p, e.id, 'Deletion Team');
    expect((await a.c.account('request-deletion', { confirm: true })).status).toBe(200);
    expect((await teams4.findTeam(getDb(), team.id)).state).toBe('dissolved');
    const [u] = await getDb().select().from(s.user).where(eq(s.user.id, a.p.user.id));
    expect(u.deletionRequestedAt).not.toBeNull();
    expect(u.disabledAt).not.toBeNull();
  });
  it('prevents a substitute from confirming for two teams in the same tournament without limiting general memberships', async () => {
    const r = await root(),
      e = await openEdition4(r),
      a = await registered4(e),
      b = await registered4(e),
      sub = await registered4(e),
      t = await openTournament4(r, e, {
        mode: 'team',
        minPlayers: 1,
        maxPlayers: 1,
        substitutes: 1,
      }),
      ta = await teams4.createTeam(a.p, e.id, 'Team One'),
      tb = await teams4.createTeam(b.p, e.id, 'Team Two');
    await join4(a, sub, ta.id);
    await join4(b, sub, tb.id);
    const ea = await entries4.createEntry(a.p, t.id, ta.id),
      eb = await entries4.createEntry(b.p, t.id, tb.id);
    await entries4.setRoster(a.p, ea.id, [
      { userId: a.p.user.id, position: 'starter' },
      { userId: sub.p.user.id, position: 'substitute' },
    ]);
    await entries4.setRoster(b.p, eb.id, [
      { userId: b.p.user.id, position: 'starter' },
      { userId: sub.p.user.id, position: 'substitute' },
    ]);
    await entries4.confirmPlayer(sub.p, ea.id, {}, true, true);
    await expect(entries4.confirmPlayer(sub.p, eb.id, {}, true, true)).rejects.toThrow(
      'ALREADY_ENTERED',
    );
  });
  it('rechecks waitlist eligibility, skips invalid candidates and prevents user-driven FIFO jumps', async () => {
    const r = await root(),
      e = await openEdition4(r),
      t = await openTournament4(r, e, { maxEntries: 1, waitingList: true }),
      a = await registered4(e),
      b = await registered4(e),
      c = await registered4(e),
      first = await solo4(a, t),
      second = await solo4(b, t),
      third = await solo4(c, t);
    await entries4.submitEntry(a.p, first.id);
    await entries4.submitEntry(b.p, second.id);
    await entries4.submitEntry(c.p, third.id);
    // A waitlisted player's repeated submission cannot jump the queue.
    expect((await entries4.submitEntry(c.p, third.id)).state).toBe('waitlisted');
    const changed = await cms.saveResource(
      r.p,
      e.id,
      { ...e.draft, requiredProfileFields: ['nickname'] },
      e.revision,
    );
    await cms.transition(r.p, changed.id, 'publish', changed.revision);
    await c.c.account('profile', {
      firstName: 'Fictional',
      lastName: 'Player',
      nickname: 'Eligible player',
      phoneCountry: 'BE',
      language: 'fr',
    });
    await entries4.cancelEntry(a.p, first.id);
    expect((await entries4.findEntry(getDb(), second.id)).state).toBe('waitlisted');
    expect((await entries4.findEntry(getDb(), third.id)).state).toBe('accepted');
  });
  it('revokes a participant’s entries when an administrator cancels GAME registration, without forging consent', async () => {
    const r = await root(),
      e = await openEdition4(r),
      a = await registered4(e),
      t = await openTournament4(r, e),
      entry = await solo4(a, t);
    await entries4.submitEntry(a.p, entry.id);
    const [reg] = await getDb()
      .select()
      .from(s.eventRegistration)
      .where(eq(s.eventRegistration.userId, a.p.user.id));
    await events4.decideEvent(r.p, reg.id, 'cancel', 'Fictional cancellation requested');
    expect((await entries4.findEntry(getDb(), entry.id)).state).toBe('cancelled');
    const [h] = await getDb()
      .select()
      .from(s.registrationHistory)
      .where(
        and(
          eq(s.registrationHistory.entryId, entry.id),
          eq(s.registrationHistory.action, 'entry.cancelled'),
        ),
      );
    expect(h.actorId).toBe(r.p.user.id);
  });
  it('refuses participant administration without actual MFA and isolates exports across editions and tournament UUIDs', async () => {
    const r = await root(),
      e = await openEdition4(r),
      other = await openEdition4(r),
      t = await openTournament4(r, e),
      t2 = await openTournament4(r, other),
      a = await registered4(e),
      c = await account();
    const entry = await solo4(a, t);
    await entries4.submitEntry(a.p, entry.id);
    const [role] = await getDb()
      .select()
      .from(s.roleDefinition)
      .where(eq(s.roleDefinition.tournamentId, t.id));
    await assignRole(r.p, {
      userId: c.p.user.id,
      roleId: role.id,
      editionId: e.id,
      tournamentId: t.id,
    });
    expect((await participationHttp4(c.c, 'admin-entry', undefined, { id: entry.id })).status).toBe(
      403,
    );
    await enableMfa(c.c);
    expect(
      (
        await participationHttp4(c.c, 'admin-export', {
          editionId: other.id,
          tournamentId: t2.id,
          columns: ['email'],
        })
      ).status,
    ).toBe(403);
  });
  it('recovers an expired outbox lease with a new lease identifier and never stores recipient coordinates in tasks', async () => {
    const r = await root(),
      e = await openEdition4(r),
      a = await registered4(e),
      oldLease = randomUUID();
    const [task] = await getDb().select().from(s.notificationOutbox);
    await getDb()
      .update(s.notificationOutbox)
      .set({
        state: 'sending',
        leaseId: oldLease,
        lockedAt: new Date(Date.now() - 600000),
        attempts: 1,
      })
      .where(eq(s.notificationOutbox.id, task.id));
    let sends = 0;
    await notifications4.processNotificationBatch({
      deliver: async () => {
        sends++;
      },
    });
    expect(sends).toBe(1);
    const [after] = await getDb()
      .select()
      .from(s.notificationOutbox)
      .where(eq(s.notificationOutbox.id, task.id));
    expect(after.state).toBe('sent');
    expect(after.attempts).toBe(2);
    expect(JSON.stringify(after)).not.toContain(a.email);
  });
});

async function setup5() {
  const r = await root(),
    e = await openEdition4(r, { priceCents: 500 });
  await finance5.saveConfiguration(
    r.p,
    e.id,
    {
      paymentsEnabled: true,
      ticketsEnabled: true,
      checkInEnabled: true,
      methods: ['cash'],
      partialPayments: true,
      collectivePayments: true,
      cancellationPolicy: 'release',
      allowWaivers: true,
      discountLimitCents: 500,
      accessConditionsConfirmed: true,
    },
    0,
  );
  return { r, e };
}
async function order5(userId: string, editionId: string) {
  const [o] = await getDb()
    .select()
    .from(s.financialOrder)
    .where(and(eq(s.financialOrder.userId, userId), eq(s.financialOrder.editionId, editionId)));
  return o;
}
async function paid5(
  r: Awaited<ReturnType<typeof root>>,
  e: Awaited<ReturnType<typeof openEdition4>>,
  a: Awaited<ReturnType<typeof account>>,
  amount = 500,
) {
  const o = await order5(a.p.user.id, e.id),
    t = await finance5.receivePayment(r.p, e.id, {
      amountCents: amount,
      method: 'cash',
      reference: 'FAKE-' + randomUUID(),
      receivedAt: new Date().toISOString(),
      idempotencyKey: randomUUID(),
      reason: 'Fictional cash receipt for isolated testing',
    });
  await finance5.allocatePayment(r.p, e.id, {
    transactionId: t.id,
    orderId: o.id,
    amountCents: amount,
    idempotencyKey: randomUUID(),
  });
  return { o, t };
}
async function tournament5(
  r: Awaited<ReturnType<typeof root>>,
  e: Awaited<ReturnType<typeof openEdition4>>,
  price: number | null,
  extra: Record<string, unknown> = {},
) {
  return openTournament4(r, e, {
    proposedFeeCents: price,
    feeApproved: true,
    substituteFeeCents: 0,
    ...extra,
  });
}
async function participation5(
  r: Awaited<ReturnType<typeof root>>,
  e: Awaited<ReturnType<typeof openEdition4>>,
  a: Awaited<ReturnType<typeof account>>,
  price: number,
  extra: Record<string, unknown> = {},
) {
  const t = await tournament5(r, e, price, extra),
    entry = await solo4(a, t);
  await entries4.submitEntry(a.p, entry.id);
  return { t, entry };
}
async function http5(c: Client, action: string, data?: unknown) {
  const request = new Request(origin + '/api/finance/' + action, {
    method: data ? 'POST' : 'GET',
    headers: c.headers(),
    body: data ? JSON.stringify(data) : undefined,
  });
  return (data ? financePost : financeGet)({
    request,
    params: { action },
    url: new URL(request.url),
  } as never);
}
describe('Phase 5 immutable finances, individual tickets and scoped admission', () => {
  beforeEach(() => {
    process.env.EVENT_REGISTRATIONS_ENABLED = 'true';
    process.env.PAYMENTS_ENABLED = 'true';
    process.env.TICKETING_ENABLED = 'true';
    process.env.CHECK_IN_ENABLED = 'true';
  });
  afterEach(() => {
    for (const key of [
      'EVENT_REGISTRATIONS_ENABLED',
      'PAYMENTS_ENABLED',
      'TICKETING_ENABLED',
      'CHECK_IN_ENABLED',
    ])
      process.env[key] = 'false';
  });
  it('bills general entry once, then only the sum of accepted paid tournaments with frozen prices', async () => {
    const { r, e } = await setup5(),
      a = await registered4(e),
      o = await order5(a.p.user.id, e.id);
    expect((await finance5.balance(getDb(), o.id)).dueCents).toBe(500);
    await participation5(r, e, a, 1500);
    expect((await finance5.balance(getDb(), o.id)).dueCents).toBe(1500);
    const { t } = await participation5(r, e, a, 2500);
    await participation5(r, e, a, 1500);
    expect((await finance5.balance(getDb(), o.id)).dueCents).toBe(5500);
    let changed = await cms.saveResource(
      r.p,
      t.id,
      { ...t.draft, proposedFeeCents: 9999 },
      t.revision,
    );
    changed = await cms.saveResource(
      r.p,
      changed.id,
      { ...changed.draft, feeApproved: true },
      changed.revision,
    );
    changed = await cms.transition(r.p, changed.id, 'publish', changed.revision);
    await finance5.refreshFinances(r.p, e.id);
    expect((await finance5.balance(getDb(), o.id)).dueCents).toBe(5500);
  });
  it('keeps general admission for a free tournament unless committee approval explicitly includes it', async () => {
    const { r, e } = await setup5(),
      a = await registered4(e),
      o = await order5(a.p.user.id, e.id);
    await participation5(r, e, a, 0);
    expect((await finance5.balance(getDb(), o.id)).dueCents).toBe(500);
    await participation5(r, e, a, 0, { freeAdmissionIncluded: true });
    expect((await finance5.balance(getDb(), o.id)).dueCents).toBe(0);
  });
  it('does not grant free entry for unknown pricing, pending entries or waiting lists', async () => {
    const { r, e } = await setup5(),
      a = await registered4(e),
      t = await tournament5(r, e, null),
      entry = await solo4(a, t);
    await entries4.submitEntry(a.p, entry.id);
    const o = await order5(a.p.user.id, e.id);
    expect((await finance5.balance(getDb(), o.id)).state).toBe('unpriced');
    await expect(ticket5.issueTicket(a.p, e.id)).rejects.toThrow('PRICE_UNKNOWN');
    const b = await registered4(e),
      manual = await tournament5(r, e, 1500, { validation: 'manual' }),
      draft = await solo4(b, manual);
    await entries4.submitEntry(b.p, draft.id);
    expect((await finance5.balance(getDb(), (await order5(b.p.user.id, e.id)).id)).dueCents).toBe(
      500,
    );
  });
  it('credits an entry payment against a later tournament and restores the general fee only after the last inclusion is cancelled', async () => {
    const { r, e } = await setup5(),
      a = await registered4(e);
    const { o, t: receipt } = await paid5(r, e, a);
    const one = await participation5(r, e, a, 1500),
      two = await participation5(r, e, a, 1500);
    expect((await finance5.balance(getDb(), o.id)).balanceCents).toBe(2500);
    await entries4.cancelEntry(a.p, one.entry.id);
    expect((await finance5.balance(getDb(), o.id)).dueCents).toBe(1500);
    expect((await read5.orderDetail(a.p, o.id)).admissionIncluded).toBe(true);
    await entries4.cancelEntry(a.p, two.entry.id);
    expect((await finance5.balance(getDb(), o.id)).dueCents).toBe(500);
    expect((await read5.orderDetail(a.p, o.id)).admissionIncluded).toBe(false);
    expect(
      (
        await getDb()
          .select()
          .from(s.paymentTransaction)
          .where(eq(s.paymentTransaction.id, receipt.id))
      )[0].amountCents,
    ).toBe(500);
  });
  it('splits a team tariff once among starters, bills substitutes explicitly and covers each selected player’s admission', async () => {
    const { r, e } = await setup5(),
      cap = await registered4(e),
      a = await registered4(e),
      sub = await registered4(e),
      team = await teams4.createTeam(cap.p, e.id, 'Financial Team');
    await join4(cap, a, team.id);
    await join4(cap, sub, team.id);
    const t = await tournament5(r, e, 3001, {
        mode: 'team',
        minPlayers: 2,
        maxPlayers: 2,
        substitutes: 1,
        feeMode: 'team',
        substituteFeeCents: 200,
      }),
      entry = await entries4.createEntry(cap.p, t.id, team.id);
    await entries4.setRoster(cap.p, entry.id, [
      { userId: cap.p.user.id, position: 'starter' },
      { userId: a.p.user.id, position: 'starter' },
      { userId: sub.p.user.id, position: 'substitute' },
    ]);
    for (const player of [cap, a, sub])
      await entries4.confirmPlayer(player.p, entry.id, {}, true, true);
    await entries4.submitEntry(cap.p, entry.id);
    const totals = [];
    for (const player of [cap, a, sub])
      totals.push(
        (await finance5.balance(getDb(), (await order5(player.p.user.id, e.id)).id)).dueCents,
      );
    expect(totals.reduce((n, a) => n + a, 0)).toBe(3201);
    expect(totals[2]).toBe(200);
    const d = await entries4.entryDetail(cap.p, entry.id);
    expect(JSON.stringify(d.financialIndicators)).not.toContain('Cents');
  });
  it('records partial and collective allocations without counting a transaction more than once', async () => {
    const { r, e } = await setup5(),
      a = await registered4(e),
      b = await registered4(e),
      oa = await order5(a.p.user.id, e.id),
      ob = await order5(b.p.user.id, e.id);
    const t = await finance5.receivePayment(r.p, e.id, {
      amountCents: 1000,
      method: 'cash',
      reference: 'FAKE-COLLECTIVE',
      receivedAt: new Date().toISOString(),
      idempotencyKey: randomUUID(),
      reason: 'Fictional collective receipt for testing',
    });
    const key = randomUUID();
    await finance5.allocatePayment(r.p, e.id, {
      transactionId: t.id,
      orderId: oa.id,
      amountCents: 200,
      idempotencyKey: key,
    });
    await finance5.allocatePayment(r.p, e.id, {
      transactionId: t.id,
      orderId: oa.id,
      amountCents: 200,
      idempotencyKey: key,
    });
    expect((await finance5.balance(getDb(), oa.id)).state).toBe('partially_paid');
    await finance5.allocatePayment(r.p, e.id, {
      transactionId: t.id,
      orderId: ob.id,
      amountCents: 500,
      idempotencyKey: randomUUID(),
    });
    const stats = await read5.financialList(r.p, e.id);
    expect(stats.stats.receivedCents).toBe(1000);
    expect(stats.stats.unallocatedCents).toBe(300);
  });
  it('serializes competing allocations from independent connections on the same final funds', async () => {
    const { r, e } = await setup5(),
      a = await registered4(e),
      b = await registered4(e),
      t = await finance5.receivePayment(r.p, e.id, {
        amountCents: 500,
        method: 'cash',
        reference: 'FAKE-RACE',
        receivedAt: new Date().toISOString(),
        idempotencyKey: randomUUID(),
        reason: 'Fictional receipt for allocation race',
      });
    const orders = await Promise.all([a, b].map((x) => order5(x.p.user.id, e.id)));
    const results = await Promise.allSettled(
      orders.map((o) =>
        finance5.allocatePayment(r.p, e.id, {
          transactionId: t.id,
          orderId: o.id,
          amountCents: 500,
          idempotencyKey: randomUUID(),
        }),
      ),
    );
    expect(results.filter((r) => r.status === 'fulfilled')).toHaveLength(1);
    expect(
      (await getDb().select().from(s.paymentAllocation)).reduce((n, a) => n + a.amountCents, 0),
    ).toBe(500);
  });
  it('uses immutable compensating records and refuses retroactive receipt edits', async () => {
    const { r, e } = await setup5(),
      a = await registered4(e),
      { o, t } = await paid5(r, e, a, 700);
    expect((await finance5.balance(getDb(), o.id)).overpaidCents).toBe(200);
    await expect(
      getDb()
        .update(s.paymentTransaction)
        .set({ amountCents: 1 })
        .where(eq(s.paymentTransaction.id, t.id)),
    ).rejects.toThrow();
    await finance5.reversePayment(
      r.p,
      e.id,
      t.id,
      'Fictional correction of duplicated cash receipt',
      randomUUID(),
    );
    expect((await finance5.balance(getDb(), o.id)).paidCents).toBe(0);
    expect(await getDb().select().from(s.paymentTransaction)).toHaveLength(2);
  });
  it('bounds approved/executed refunds transactionally and never sends money automatically', async () => {
    const { r, e } = await setup5(),
      a = await registered4(e),
      { o } = await paid5(r, e, a);
    const refunds = await Promise.all(
      [1, 2].map(() =>
        finance5.requestRefund(a.p, e.id, {
          orderId: o.id,
          amountCents: 400,
          reason: 'Fictional cancellation refund request',
          idempotencyKey: randomUUID(),
        }),
      ),
    );
    const outcomes = await Promise.allSettled(
      refunds.map((rf) =>
        finance5.decideRefund(r.p, e.id, {
          id: rf.id,
          action: 'approve',
          reason: 'Fictional refund approval for testing',
          idempotencyKey: randomUUID(),
        }),
      ),
    );
    expect(outcomes.filter((x) => x.status === 'fulfilled')).toHaveLength(1);
    const approved = (
        await getDb().select().from(s.refund).where(eq(s.refund.state, 'approved'))
      )[0],
      key = randomUUID();
    expect((await finance5.balance(getDb(), o.id)).refundedCents).toBe(0);
    await finance5.decideRefund(r.p, e.id, {
      id: approved.id,
      action: 'execute',
      reason: 'Fictional bank execution recorded manually',
      idempotencyKey: key,
    });
    await finance5.decideRefund(r.p, e.id, {
      id: approved.id,
      action: 'execute',
      reason: 'Fictional bank execution retry',
      idempotencyKey: key,
    });
    expect((await finance5.balance(getDb(), o.id)).refundedCents).toBe(400);
  });
  it('allows a permitted waiver and requires paid/onsite conditions before issuing one ticket per person', async () => {
    const { r, e } = await setup5(),
      a = await registered4(e),
      o = await order5(a.p.user.id, e.id);
    await expect(ticket5.issueTicket(a.p, e.id)).rejects.toThrow('PAYMENT_DUE');
    await finance5.adjustOrder(r.p, e.id, {
      orderId: o.id,
      amountCents: -500,
      kind: 'waiver',
      reason: 'Fictional committee-approved fee waiver',
      idempotencyKey: randomUUID(),
    });
    const first = await ticket5.issueTicket(a.p, e.id),
      again = await ticket5.issueTicket(a.p, e.id);
    expect(first.id).toBe(again.id);
    await participation5(r, e, a, 0, { freeAdmissionIncluded: true });
    expect((await ticket5.issueTicket(a.p, e.id)).id).toBe(first.id);
    expect(await getDb().select().from(s.ticket)).toHaveLength(1);
  });
  it('validates tickets through authenticated POST only, rejects a wrong edition, revokes and reissues securely', async () => {
    const { r, e } = await setup5(),
      a = await registered4(e),
      payment = await paid5(r, e, a);
    expect(payment.o.id).toBeTruthy();
    const issued = await ticket5.issueTicket(a.p, e.id),
      row = (await getDb().select().from(s.ticket))[0];
    const tok = await symmetricDecrypt({
      key: (await import('node:crypto'))
        .createHash('sha256')
        .update('game-ticket-v1:' + process.env.BETTER_AUTH_SECRET)
        .digest('hex'),
      data: row.tokenCiphertext,
    });
    expect(tok).not.toContain(a.email);
    const other = await openEdition4(r);
    await expect(ticket5.inspectTicket(r.p, other.id, tok)).rejects.toThrow('WRONG_EDITION');
    expect((await http5(a.c, 'inspect', { editionId: e.id, ticket: tok })).status).toBe(403);
    expect((await http5(r.c, 'check-in')).status).toBe(404);
    expect(await getDb().select().from(s.checkInEvent)).toHaveLength(0);
    await ticket5.revokeTicket(r.p, e.id, issued.id, 'Fictional ticket lost or compromised');
    await expect(
      ticket5.checkIn(r.p, e.id, {
        ticket: tok,
        action: 'arrive',
        method: 'qr',
        reason: '',
        idempotencyKey: randomUUID(),
      }),
    ).rejects.toThrow('TICKET_REVOKED');
    await ticket5.issueTicket(r.p, e.id, a.p.user.id, true, 'Fictional secure ticket replacement');
    await expect(ticket5.inspectTicket(r.p, e.id, tok)).rejects.toThrow('UNKNOWN_TICKET');
    expect((await getDb().select().from(s.ticket))[0].id).toBe(issued.id);
  });
  it('records one arrival across two simultaneous devices and preserves motivated corrections', async () => {
    const { r, e } = await setup5(),
      a = await registered4(e);
    await paid5(r, e, a);
    await ticket5.issueTicket(a.p, e.id);
    const t = (await getDb().select().from(s.ticket))[0];
    const results = await Promise.all(
      [1, 2].map(() =>
        ticket5.checkIn(r.p, e.id, {
          ticket: t.reference,
          action: 'arrive',
          method: 'reference',
          reason: '',
          idempotencyKey: randomUUID(),
        }),
      ),
    );
    expect(await getDb().select().from(s.checkInEvent)).toHaveLength(1);
    expect(results.some((r) => 'alreadyArrived' in r)).toBe(true);
    await ticket5.checkIn(r.p, e.id, {
      ticket: t.reference,
      action: 'undo',
      method: 'correction',
      reason: 'Fictional mistaken arrival correction',
      idempotencyKey: randomUUID(),
    });
    expect((await ticket5.attendance(getDb(), e.id, a.p.user.id)).arrived).toBe(false);
    const ack = (
      await getDb()
        .select()
        .from(s.auditEvent)
        .where(eq(s.auditEvent.action, 'finance.checkin-duplicate'))
    )[0];
    expect(
      await ticket5.checkIn(r.p, e.id, {
        ticket: t.reference,
        action: 'arrive',
        method: 'reference',
        reason: '',
        idempotencyKey: ack.resourceId!,
      }),
    ).toHaveProperty('alreadyArrived', true);
    expect((await ticket5.attendance(getDb(), e.id, a.p.user.id)).arrived).toBe(false);
  });
  it('invalidates cancelled registration tickets without deleting financial history', async () => {
    const { r, e } = await setup5(),
      a = await registered4(e),
      { o } = await paid5(r, e, a);
    await ticket5.issueTicket(a.p, e.id);
    const reg = (await getDb().select().from(s.eventRegistration))[0];
    await events4.cancelEvent(a.p, reg.id);
    expect((await getDb().select().from(s.ticket))[0].state).toBe('revoked');
    expect((await finance5.balance(getDb(), o.id)).overpaidCents).toBe(500);
    expect(await getDb().select().from(s.paymentTransaction)).toHaveLength(1);
  });
  it('separates treasury, check-in and tournament permissions and rejects cross-edition UUIDs without MFA', async () => {
    const { r, e } = await setup5(),
      other = await openEdition4(r),
      a = await registered4(e),
      clerk = await account(),
      treasurer = await account();
    await enableMfa(clerk.c);
    await enableMfa(treasurer.c);
    await assignRole(r.p, {
      userId: clerk.p.user.id,
      roleId: operationalRoles['check-in'],
      editionId: e.id,
    });
    await assignRole(r.p, {
      userId: treasurer.p.user.id,
      roleId: operationalRoles.treasurer,
      editionId: e.id,
    });
    const cp = await clerk.c.principal(),
      tp = await treasurer.c.principal();
    await expect(read5.financialList(cp, e.id)).rejects.toThrow('FORBIDDEN');
    expect(JSON.stringify(await read5.searchAdmission(cp, e.id, 'Fictional'))).not.toContain(
      a.email,
    );
    await expect(finance5.saveConfiguration(tp, e.id, {}, 1)).rejects.toThrow('FORBIDDEN');
    await expect(read5.financialList(tp, other.id)).rejects.toThrow('FORBIDDEN');
    await expect(
      read5.orderDetail(a.p, (await order5(a.p.user.id, e.id)).id),
    ).resolves.toBeTruthy();
    const b = await account();
    await expect(read5.orderDetail(b.p, (await order5(a.p.user.id, e.id)).id)).rejects.toThrow(
      'MFA_REQUIRED',
    );
  });
  it('blocks real-operation gates independently while retaining public account signup', async () => {
    const { r, e } = await setup5(),
      a = await registered4(e);
    process.env.PAYMENTS_ENABLED = 'false';
    expect(
      (
        await http5(r.c, 'receive', {
          editionId: e.id,
          amountCents: 500,
          method: 'cash',
          reference: 'FAKE',
          receivedAt: new Date().toISOString(),
          idempotencyKey: randomUUID(),
          reason: 'Fictional rejected gated operation',
        })
      ).status,
    ).toBe(409);
    expect(await getDb().select().from(s.paymentTransaction)).toHaveLength(0);
    process.env.TICKETING_ENABLED = 'false';
    await expect(ticket5.issueTicket(a.p, e.id)).rejects.toThrow('ADMISSION_DISABLED');
    expect((await signup()).email).toContain('@example.invalid');
  });
  it('charges only accepted entries and transactionally reprices a FIFO promotion', async () => {
    const { r, e } = await setup5(),
      a = await registered4(e),
      b = await registered4(e),
      t = await tournament5(r, e, 1500, { maxEntries: 1, waitingList: true }),
      first = await solo4(a, t),
      second = await solo4(b, t);
    await entries4.submitEntry(a.p, first.id);
    await entries4.submitEntry(b.p, second.id);
    expect((await finance5.balance(getDb(), (await order5(b.p.user.id, e.id)).id)).dueCents).toBe(
      500,
    );
    await entries4.cancelEntry(a.p, first.id);
    expect((await finance5.balance(getDb(), (await order5(b.p.user.id, e.id)).id)).dueCents).toBe(
      1500,
    );
    expect((await finance5.balance(getDb(), (await order5(a.p.user.id, e.id)).id)).dueCents).toBe(
      500,
    );
  });
  it('keeps onsite payment due distinct from a paid ticket and requires payment before admission', async () => {
    const { r, e } = await setup5(),
      a = await registered4(e);
    const cfg = await finance5.configuration(getDb(), e.id);
    await finance5.saveConfiguration(
      r.p,
      e.id,
      { ...cfg.data, ticketPolicy: 'on_site' },
      cfg.revision,
    );
    await ticket5.issueTicket(a.p, e.id);
    const t = (await getDb().select().from(s.ticket))[0];
    expect((await ticket5.admissionEligibility(getDb(), e.id, a.p.user.id)).code).toBe(
      'ON_SITE_PAYMENT_DUE',
    );
    await expect(
      ticket5.checkIn(r.p, e.id, {
        ticket: t.reference,
        action: 'arrive',
        method: 'reference',
        reason: '',
        idempotencyKey: randomUUID(),
      }),
    ).rejects.toThrow('PAYMENT_DUE');
    await paid5(r, e, a);
    await expect(
      ticket5.checkIn(r.p, e.id, {
        ticket: t.reference,
        action: 'arrive',
        method: 'reference',
        reason: '',
        idempotencyKey: randomUUID(),
      }),
    ).resolves.toBeTruthy();
  });
  it('requires explicit bank change confirmation and blocks stale configuration revisions', async () => {
    const { r, e } = await setup5(),
      cfg = await finance5.configuration(getDb(), e.id);
    await expect(
      finance5.saveConfiguration(
        r.p,
        e.id,
        { ...cfg.data, beneficiary: 'Fictional organizer' },
        cfg.revision,
        false,
      ),
    ).rejects.toThrow('BANK_CHANGE_CONFIRMATION_REQUIRED');
    await finance5.saveConfiguration(
      r.p,
      e.id,
      { ...cfg.data, beneficiary: 'Fictional organizer' },
      cfg.revision,
      true,
    );
    await expect(
      finance5.saveConfiguration(r.p, e.id, cfg.data, cfg.revision, true),
    ).rejects.toThrow('REVISION_CONFLICT');
  });
  it('takes treasury permission removal into account on the next request and protects financial CSV cells', async () => {
    const { r, e } = await setup5(),
      a = await registered4(e),
      treasurer = await account();
    await enableMfa(treasurer.c);
    const assignment = await assignRole(r.p, {
        userId: treasurer.p.user.id,
        roleId: operationalRoles.treasurer,
        editionId: e.id,
      }),
      tp = await treasurer.c.principal();
    await getDb()
      .update(s.user)
      .set({ firstName: '=FAKE_FORMULA' })
      .where(eq(s.user.id, a.p.user.id));
    const csv = await read5.exportFinance(tp, e.id, ['firstName', 'dueCents'], {}, 'fr');
    expect(csv).toContain("'=FAKE_FORMULA");
    expect(csv).not.toContain(a.email);
    await removeRole(r.p, assignment!.id);
    await expect(read5.financialList(tp, e.id)).rejects.toThrow('FORBIDDEN');
  });
  it('blocks cross-origin financial writes and duplicate receipts and preserves notifications after SMTP failure', async () => {
    const { r, e } = await setup5(),
      a = await registered4(e),
      input = {
        editionId: e.id,
        amountCents: 500,
        method: 'cash',
        reference: 'FAKE-UNIQUE',
        receivedAt: new Date().toISOString(),
        idempotencyKey: randomUUID(),
        reason: 'Fictional receipt for idempotency test',
      };
    const req = new Request(origin + '/api/finance/receive', {
      method: 'POST',
      headers: { ...Object.fromEntries(r.c.headers()), origin: 'https://attacker.invalid' },
      body: JSON.stringify(input),
    });
    expect(
      (
        await financePost({
          request: req,
          params: { action: 'receive' },
          url: new URL(req.url),
        } as never)
      ).status,
    ).toBe(403);
    expect((await http5(r.c, 'receive', input)).status).toBe(200);
    expect((await http5(r.c, 'receive', input)).status).toBe(200);
    expect((await http5(r.c, 'receive', { ...input, idempotencyKey: randomUUID() })).status).toBe(
      409,
    );
    await paid5(r, e, a);
    const order = await order5(a.p.user.id, e.id);
    await notifications4.processNotificationBatch({
      deliver: async () => {
        throw Error('Fictional SMTP failure');
      },
    });
    expect((await finance5.balance(getDb(), order.id)).paidCents).toBe(500);
    expect(
      (await getDb().select().from(s.notificationOutbox)).some((x) => x.state === 'pending'),
    ).toBe(true);
  });
  it('permits only one concurrent refund execution and blocks admission for a financial dispute', async () => {
    const { r, e } = await setup5(),
      a = await registered4(e),
      { o } = await paid5(r, e, a);
    await finance5.markFinancialException(
      r.p,
      e.id,
      o.id,
      'dispute',
      'Fictional financial dispute awaiting review',
    );
    await expect(ticket5.issueTicket(a.p, e.id)).rejects.toThrow('FINANCIAL_REVIEW_REQUIRED');
    await finance5.markFinancialException(
      r.p,
      e.id,
      o.id,
      'none',
      'Fictional dispute resolved by the treasurer',
    );
    const rf = await finance5.requestRefund(a.p, e.id, {
      orderId: o.id,
      amountCents: 500,
      reason: 'Fictional full refund request for testing',
      idempotencyKey: randomUUID(),
    });
    await finance5.decideRefund(r.p, e.id, {
      id: rf.id,
      action: 'approve',
      reason: 'Fictional refund approved by treasury',
      idempotencyKey: randomUUID(),
    });
    const result = await Promise.allSettled(
      [1, 2].map(() =>
        finance5.decideRefund(r.p, e.id, {
          id: rf.id,
          action: 'execute',
          reason: 'Fictional manual refund execution recorded',
          idempotencyKey: randomUUID(),
        }),
      ),
    );
    expect(result.filter((x) => x.status === 'fulfilled')).toHaveLength(1);
    expect((await finance5.balance(getDb(), o.id)).refundedCents).toBe(500);
  });
  it('lets a tournament manager propose a new price while only the committee can approve it', async () => {
    const { r, e } = await setup5(),
      t = await tournament5(r, e, 1500),
      manager = await account();
    await enableMfa(manager.c);
    const [role] = await getDb()
      .select()
      .from(s.roleDefinition)
      .where(eq(s.roleDefinition.tournamentId, t.id));
    await assignRole(r.p, {
      userId: manager.p.user.id,
      roleId: role.id,
      editionId: e.id,
      tournamentId: t.id,
    });
    const actor = await manager.c.principal();
    const proposal = await cms.saveResource(
      actor,
      t.id,
      { ...t.draft, proposedFeeCents: 2000, feeApproved: true },
      t.revision,
    );
    expect(proposal.draft.feeApproved).toBe(false);
    await expect(
      cms.saveResource(actor, t.id, { ...proposal.draft, feeApproved: true }, proposal.revision),
    ).rejects.toThrow('FORBIDDEN');
    const approved = await cms.saveResource(
      r.p,
      t.id,
      { ...proposal.draft, feeApproved: true },
      proposal.revision,
    );
    expect(approved.draft.feeApproved).toBe(true);
  });
  it('includes general admission for a paid substitute even when the starting-player tournament fee is zero', async () => {
    const { r, e } = await setup5(),
      cap = await registered4(e),
      sub = await registered4(e),
      team = await teams4.createTeam(cap.p, e.id, 'Substitute Admission Test');
    await join4(cap, sub, team.id);
    const t = await tournament5(r, e, 0, {
        mode: 'team',
        minPlayers: 1,
        maxPlayers: 1,
        substitutes: 1,
        substituteFeeCents: 200,
        freeAdmissionIncluded: false,
      }),
      entry = await entries4.createEntry(cap.p, t.id, team.id);
    await entries4.setRoster(cap.p, entry.id, [
      { userId: cap.p.user.id, position: 'starter' },
      { userId: sub.p.user.id, position: 'substitute' },
    ]);
    for (const p of [cap, sub]) await entries4.confirmPlayer(p.p, entry.id, {}, true, true);
    await entries4.submitEntry(cap.p, entry.id);
    expect((await finance5.balance(getDb(), (await order5(cap.p.user.id, e.id)).id)).dueCents).toBe(
      500,
    );
    expect((await finance5.balance(getDb(), (await order5(sub.p.user.id, e.id)).id)).dueCents).toBe(
      200,
    );
  });
});

describe('badge templates, printing and scoped HTTP', () => {
  beforeEach(() => {
    process.env.BADGE_EXPORTS_ENABLED = 'false';
    process.env.EVENT_REGISTRATIONS_ENABLED = 'true';
  });
  afterEach(() => {
    process.env.BADGE_EXPORTS_ENABLED = 'false';
    process.env.EVENT_REGISTRATIONS_ENABLED = 'false';
    process.env.PAYMENTS_ENABLED = 'false';
    process.env.TICKETING_ENABLED = 'false';
  });
  async function http(c: Client, action: string, value: unknown, foreign = false) {
    const headers = c.headers();
    if (foreign) headers.set('Origin', 'https://foreign.example.invalid');
    const req = new Request(origin + '/api/badges/' + action, {
      method: 'POST',
      headers,
      body: JSON.stringify(value),
    });
    return badgePost({ request: req, params: { action }, url: new URL(req.url) } as never);
  }
  it('saves optimistic templates and rejects cross-edition UUIDs, CSRF, extra roles and stale edits', async () => {
    const r = await root(),
      c = await account(),
      e = await fixtureEdition(r),
      other = await fixtureEdition(r);
    await enableMfa(c.c);
    c.p = await c.c.principal();
    await assignRole(r.p, { userId: c.p.user.id, roleId: baseRoles.comitee, editionId: e.id });
    const template = await badges.saveTemplate(c.p, {
      editionId: e.id,
      data: { name: 'Fictional template', config: {} },
    });
    expect(template.enabled).toBe(false);
    expect(template.config.includeNames).toBe(false);
    const edits = await Promise.allSettled(
      [1, 2].map((n) =>
        badges.saveTemplate(c.p, {
          editionId: e.id,
          id: template.id,
          revision: 0,
          data: { name: 'Concurrent ' + n, config: {} },
        }),
      ),
    );
    expect(edits.filter((x) => x.status === 'fulfilled')).toHaveLength(1);
    await expect(
      badges.saveTemplate(c.p, {
        editionId: other.id,
        id: template.id,
        revision: 0,
        data: { name: 'Forged', config: {} },
      }),
    ).rejects.toThrow('FORBIDDEN');
    expect(
      (await http(c.c, 'save', { editionId: other.id, data: { name: 'Forged', config: {} } }))
        .status,
    ).toBe(403);
    expect(
      (
        await http(c.c, 'save', {
          editionId: e.id,
          data: { name: 'Injected', role: 'superadmin', config: {} },
        })
      ).status,
    ).toBe(400);
    expect((await http(c.c, 'selection', { editionId: e.id }, true)).status).toBe(403);
    const anon = await http(new Client(), 'selection', { editionId: e.id });
    expect(anon.status).toBe(401);
    expect(anon.headers.get('cache-control')).toBe('private, no-store');
    const [assignment] = await getDb()
      .select()
      .from(s.roleAssignment)
      .where(and(eq(s.roleAssignment.userId, c.p.user.id), eq(s.roleAssignment.editionId, e.id)));
    await removeRole(r.p, assignment.id);
    await expect(badges.templates(c.p, e.id)).rejects.toThrow('FORBIDDEN');
  });
  it('keeps selection minimal, confines tournament managers, and distinguishes team lookup scopes', async () => {
    const r = await root(),
      e = await openEdition4(r),
      other = await openEdition4(r),
      t = await openTournament4(r, e),
      t2 = await openTournament4(r, e),
      a = await registered4(e),
      outsider = await registered4(other),
      manager = await account();
    const entry = await solo4(a, t);
    await entries4.submitEntry(a.p, entry.id);
    await manager.c.account('profile', {
      firstName: 'Fictional',
      lastName: 'Manager',
      nickname: 'Private manager',
      username: 'badge_manager',
      language: 'fr',
    });
    await enableMfa(manager.c);
    manager.p = await manager.c.principal();
    const role = await ensureTournamentRole(t.id);
    await assignRole(r.p, {
      userId: manager.p.user.id,
      roleId: role.id,
      editionId: e.id,
      tournamentId: t.id,
    });
    const minimal = await badges.badgeSelection(manager.p, { editionId: e.id, tournamentId: t.id });
    expect(minimal.rows.some((u) => u.id === a.p.user.id)).toBe(true);
    expect(minimal.rows.some((u) => u.id === outsider.p.user.id)).toBe(false);
    expect(JSON.stringify(minimal)).not.toContain(a.email);
    expect(JSON.stringify(minimal)).not.toContain('firstName');
    expect(JSON.stringify(minimal)).not.toContain('phone');
    await expect(
      badges.badgeSelection(manager.p, { editionId: e.id, tournamentId: t2.id }),
    ).rejects.toThrow('FORBIDDEN');
    expect(
      (await http(manager.c, 'selection', { editionId: other.id, tournamentId: t.id })).status,
    ).toBe(403);
    await expect(
      badges.saveTemplate(manager.p, { editionId: e.id, data: { name: 'Escalation', config: {} } }),
    ).rejects.toThrow('FORBIDDEN');
    const team = await teams4.createTeam(a.p, e.id, 'Badge Fixture');
    expect(
      (await badges.badgeTeams(r.p, { editionId: e.id, q: 'Badge Fixture' })).rows.map((x) => x.id),
    ).toContain(team.id);
    await expect(
      badges.badgeSelection(manager.p, { editionId: e.id, tournamentId: t.id, teamId: team.id }),
    ).rejects.toThrow('INVALID_SCOPE');
  });
  it('keeps real exports closed, allows fictional previews, deduplicates selected accounts and does not change finance/admission/roles', async () => {
    const r = await root(),
      e = await openEdition4(r),
      a = await registered4(e),
      other = await account();
    const tpl = await badges.saveTemplate(r.p, {
      editionId: e.id,
      data: { name: 'Fictional player', enabled: true, config: {} },
    });
    const request = {
      templateId: tpl.id,
      userIds: [a.p.user.id, a.p.user.id],
      language: 'fr',
      mode: 'sheet',
    };
    await expect(badges.exportBadges(r.p, request)).rejects.toThrow('BADGE_EXPORTS_DISABLED');
    const preview = await http(r.c, 'sample', { editionId: e.id, config: {}, language: 'en' });
    expect(preview.status).toBe(200);
    expect(preview.headers.get('content-type')).toBe('application/pdf');
    expect(preview.headers.get('cache-control')).toBe('private, no-store');
    expect(
      Buffer.from(await preview.arrayBuffer())
        .subarray(0, 5)
        .toString(),
    ).toBe('%PDF-');
    process.env.BADGE_EXPORTS_ENABLED = 'true';
    await expect(
      badges.exportBadges(r.p, { ...request, userIds: [other.p.user.id] }),
    ).rejects.toThrow('INVALID_BADGE_SELECTION');
    const avatarBytes = await sharp({
      create: { width: 32, height: 32, channels: 3, background: '#52dfae' },
    })
      .png()
      .toBuffer();
    await (
      await import('../../src/server/services/avatar')
    ).replaceAvatar(a.p.user.id, avatarBytes, { x: 0.5, y: 0.5, zoom: 1 });
    const before = await getPool().query(
      'select (select count(*) from payment_transaction)::int payments,(select count(*) from ticket)::int tickets,(select count(*) from check_in_event)::int arrivals,(select count(*) from role_assignment)::int roles',
    );
    const output = await http(r.c, 'export', request);
    expect(output.status).toBe(200);
    expect(output.headers.get('x-badge-count')).toBe('1');
    const pdfPath = join(cmsFolder, 'badge-avatar.pdf');
    await fsWrite(pdfPath, Buffer.from(await output.arrayBuffer()));
    expect(execFileSync(pdfBin('pdfimages'), ['-list', pdfPath], { encoding: 'utf8' })).toMatch(
      /\d+\s+\d+\s+image\s+256\s+256/,
    );

    const after = await getPool().query(
      'select (select count(*) from payment_transaction)::int payments,(select count(*) from ticket)::int tickets,(select count(*) from check_in_event)::int arrivals,(select count(*) from role_assignment)::int roles',
    );
    expect(after.rows).toEqual(before.rows);
    const [audit] = await getDb()
      .select()
      .from(s.auditEvent)
      .where(eq(s.auditEvent.action, 'badge.exported'));
    expect(audit.editionId).toBe(e.id);
    expect(audit.reason).toBe('count=1;pages=1');
    expect(JSON.stringify(audit)).not.toContain(a.email);
    const noMfa = { ...r.p, session: { ...r.p.session, mfaVerifiedAt: null } };
    await expect(badges.exportBadges(noMfa, request)).rejects.toThrow('MFA_REQUIRED');
  });
  it('protects template logo references and requires publication rights for real printing', async () => {
    const r = await root(),
      e = await openEdition4(r),
      a = await registered4(e),
      other = await fixtureEdition(r);
    const bytes = await sharp({
      create: { width: 24, height: 24, channels: 3, background: '#42e1dd' },
    })
      .png()
      .toBuffer();
    const asset = await cmsMedia.uploadMedia(r.p, {
      editionId: e.id,
      alt: { fr: 'Logo fictif', en: 'Fictional logo' },
      category: 'logo',
      bytes,
    });
    const template = await badges.saveTemplate(r.p, {
      editionId: e.id,
      data: { name: 'Logo template', enabled: true, config: { logoMediaId: asset.id } },
    });
    await expect(cmsMedia.deleteMedia(r.p, asset.id)).rejects.toThrow('MEDIA_REFERENCED');
    await expect(
      badges.saveTemplate(r.p, {
        editionId: other.id,
        data: { name: 'Foreign logo', config: { logoMediaId: asset.id } },
      }),
    ).rejects.toThrow('INVALID_MEDIA');
    process.env.BADGE_EXPORTS_ENABLED = 'true';
    const input = {
      templateId: template.id,
      userIds: [a.p.user.id],
      language: 'en',
      mode: 'individual',
    };
    await expect(badges.exportBadges(r.p, input)).rejects.toThrow('MEDIA_RIGHTS_REQUIRED');
    await cmsMedia.publishMedia(r.p, asset.id, {
      alt: { fr: 'Logo fictif', en: 'Fictional logo' },
      public: true,
      rightsReference: 'Fictional operator-owned fixture',
    });
    expect((await badges.exportBadges(r.p, input)).count).toBe(1);
    await badges.deleteTemplate(r.p, {
      editionId: e.id,
      id: template.id,
      revision: template.revision,
    });
    await cmsMedia.deleteMedia(r.p, asset.id);
  });
  it('prints only an existing live ticket QR, decodes it from the PDF and honours revocation without issuing or checking in', async () => {
    process.env.PAYMENTS_ENABLED = 'true';
    process.env.TICKETING_ENABLED = 'true';
    process.env.BADGE_EXPORTS_ENABLED = 'true';
    const { r, e } = await setup5(),
      a = await registered4(e);
    await paid5(r, e, a);
    const issued = await ticket5.issueTicket(a.p, e.id);
    const template = await badges.saveTemplate(r.p, {
      editionId: e.id,
      data: { name: 'Fictional QR template', enabled: true, config: { includeQr: true } },
    });
    const token = await ticket5.ticketTokenForBadge(r.p, e.id, a.p.user.id);
    expect(token).toBeTruthy();
    const output = await badges.exportBadges(r.p, {
      templateId: template.id,
      userIds: [a.p.user.id],
      language: 'en',
      mode: 'individual',
    });
    const folder = await mkdtemp(join(tmpdir(), 'game-badge-qr-'));
    try {
      const file = join(folder, 'badge.pdf'),
        prefix = join(folder, 'badge');
      await fsWrite(file, output.bytes);
      execFileSync(pdfBin('pdftoppm'), ['-r', '300', '-png', '-singlefile', file, prefix]);
      const pixels = 300 / 25.4,
        qr = await sharp(prefix + '.png')
          .extract({
            left: Math.round(61 * pixels),
            top: Math.round(31 * pixels),
            width: Math.floor(20 * pixels),
            height: Math.floor(20 * pixels),
          })
          .greyscale()
          .raw()
          .toBuffer({ resolveWithObject: true });
      const { QRCodeReader, BinaryBitmap, HybridBinarizer, RGBLuminanceSource } =
        await import('@zxing/library');
      const decoded = new QRCodeReader()
        .decode(
          new BinaryBitmap(
            new HybridBinarizer(
              new RGBLuminanceSource(new Uint8ClampedArray(qr.data), qr.info.width, qr.info.height),
            ),
          ),
        )
        .getText();
      expect(decoded).toBe(token);
      expect(await getDb().select().from(s.ticket)).toHaveLength(1);
      expect(await getDb().select().from(s.checkInEvent)).toHaveLength(0);
      await ticket5.revokeTicket(r.p, e.id, issued.id, 'Fictional badge QR revocation test');
      expect(await ticket5.ticketTokenForBadge(r.p, e.id, a.p.user.id)).toBeUndefined();
      expect((await ticket5.inspectTicket(r.p, e.id, decoded)).eligibility.code).toBe(
        'TICKET_REVOKED',
      );
      process.env.TICKETING_ENABLED = 'false';
      expect(await ticket5.ticketTokenForBadge(r.p, e.id, a.p.user.id)).toBeUndefined();
    } finally {
      await rm(folder, { recursive: true, force: true });
    }
  });
  it('produces exact physical dimensions, pagination, embedded international text, and fails safely on unsupported scripts/overflow', async () => {
    const dir = await mkdtemp(join(tmpdir(), 'game-badge-pdf-'));
    try {
      const names = [
        'Fictional Example',
        'Fixture With A Long International Nickname',
        'Αλέξανδρος',
        'Иван',
        '山田太郎',
        '김민수',
        'محمد علي',
        'محمد 42 علي',
        'Mixed Example',
        '\u0916\u093f\u0932\u093e\u0921\u093c\u0940',
        '\u05e9\u05d7\u05e7\u05df \u05d3\u05d5\u05d2\u05de\u05d4',
        'Fixture \u{1f3ae}\u{1f680}',
        'Fixture \u{1f469}\u200d\u{1f4bb}',
      ];
      const config = badgeConfig.parse({}),
        people = names.map((nickname, i) => ({
          id: String(i),
          nickname,
          username: 'fixture_' + i,
          tournaments: [],
        }));
      const pdf = await renderBadges({
        config,
        edition: { name: 'GAME TEST', dates: '5-7 March 2028' },
        people,
        language: 'en',
        mode: 'sheet',
      });
      expect(pdf.pages).toBe(2);
      expect(pdf.count).toBe(13);
      expect(pdf.warnings).toEqual([]);
      const file = join(dir, 'sheet.pdf');
      await fsWrite(file, pdf.bytes);
      const info = execFileSync(pdfBin('pdfinfo'), [file], { encoding: 'utf8' });
      expect(info).toMatch(/Pages:\s+2/);
      expect(info).toMatch(/Page size:\s+595\.\d+ x 841\.\d+ pts/);
      expect(info).toMatch(/JavaScript:\s+no/);
      const content = execFileSync(pdfBin('pdftotext'), ['-layout', file, '-'], {
        encoding: 'utf8',
      }).replace(/[\u202a-\u202e\u2066-\u2069]/g, '');
      for (const text of ['Fictional Example', '山田太郎', '김민수', 'محمد علي'])
        expect(content).toContain(text);
      const one = await renderBadges({
        config,
        edition: { name: 'GAME TEST', dates: '2028' },
        people: [people[0], people[0]],
        language: 'fr',
        mode: 'individual',
      });
      expect(one.count).toBe(1);
      const single = join(dir, 'single.pdf');
      await fsWrite(single, one.bytes);
      const singleInfo = execFileSync(pdfBin('pdfinfo'), [single], { encoding: 'utf8' });
      const size = singleInfo.match(/Page size:\s+([\d.]+) x ([\d.]+)/)!;
      expect((Number(size[1]) * 25.4) / 72).toBeCloseTo(85, 2);
      expect((Number(size[2]) * 25.4) / 72).toBeCloseTo(55, 2);
      await expect(
        renderBadges({
          config,
          edition: { name: 'GAME TEST', dates: '2028' },
          people: [{ id: 'unknown', nickname: String.fromCodePoint(0x10ffff), tournaments: [] }],
          language: 'en',
          mode: 'sheet',
        }),
      ).rejects.toThrow('BADGE_UNSUPPORTED_CHARACTERS');
      await expect(
        renderBadges({
          config,
          edition: { name: 'GAME TEST', dates: '2028' },
          people: [
            {
              id: 'overflow',
              nickname: 'Fixture',
              tournaments: Array(40).fill('Very long fictional tournament name'),
            },
          ],
          language: 'en',
          mode: 'sheet',
        }),
      ).rejects.toThrow('BADGE_CONTENT_OVERFLOW');
    } finally {
      await rm(dir, { recursive: true, force: true });
    }
  });
});

async function foodFixture(options: { stock?: number; capacity?: number } = {}) {
  const r = await root(),
    edition = await fixtureEdition(r, true);
  Object.assign(process.env, {
    FOOD_MENU_ENABLED: 'true',
    FOOD_RESERVATIONS_ENABLED: 'true',
    FOOD_KITCHEN_ENABLED: 'true',
  });
  const config = await foodCatalogue.saveFoodConfiguration(r.p, {
    editionId: edition.id,
    revision: 0,
    publish: true,
    data: {
      menuPublished: true,
      reservationsEnabled: true,
      kitchenEnabled: true,
      eligibility: 'verified-account',
    },
  });
  const category = await foodCatalogue.saveFoodCategory(r.p, {
    editionId: edition.id,
    publish: true,
    data: { title: { fr: 'Catégorie fictive', en: 'Fictional category' } },
  });
  const start = new Date(Date.now() + 86400000).toISOString(),
    end = new Date(Date.now() + 88200000).toISOString();
  const slot = await foodCatalogue.saveFoodSlot(r.p, {
    editionId: edition.id,
    data: {
      label: { fr: 'Créneau fictif', en: 'Fictional slot' },
      startsAt: start,
      endsAt: end,
      status: 'open',
      capacityMode: 'limited',
      capacityOrders: options.capacity ?? 10,
    },
  });
  const product = await foodCatalogue.saveFoodProduct(r.p, {
    editionId: edition.id,
    publish: true,
    data: {
      title: { fr: 'Produit fictif', en: 'Fictional product' },
      categoryId: category.id,
      allergensConfirmed: true,
      stockMode: 'limited',
      stockTotal: options.stock ?? 10,
      allSlots: true,
      available: true,
      indicativePriceCents: 321,
    },
  });
  const input = (key: string = randomUUID(), quantity = 1) => ({
    editionId: edition.id,
    slotId: slot.id,
    lines: [{ productId: product.id, productVersion: product.publishedVersion, quantity }],
    idempotencyKey: key,
  });
  return { r, edition, config, category, slot, product, input };
}
async function foodHttp(c: Client, action: string, input: unknown) {
  const request = new Request(origin + '/api/catering/' + action, {
    method: 'POST',
    headers: c.headers(),
    body: JSON.stringify(input),
  });
  return foodPost({ request, url: new URL(request.url), params: { action } } as never);
}
describe('catering reservations isolated from financial obligations', () => {
  it('separates drafts/publication, checks revisions and keeps the menu closed behind the independent gate', async () => {
    const f = await foodFixture();
    expect((await foodCatalogue.publicFoodMenu(f.edition.id)).products[0].title.fr).toBe(
      'Produit fictif',
    );
    const modified = await foodCatalogue.saveFoodProduct(f.r.p, {
      editionId: f.edition.id,
      id: f.product.id,
      revision: f.product.revision,
      data: { ...f.product.draft, title: { fr: 'Brouillon privé', en: '' } },
    });
    expect((await foodCatalogue.publicFoodMenu(f.edition.id)).products[0].title.fr).toBe(
      'Produit fictif',
    );
    await expect(
      foodCatalogue.saveFoodProduct(f.r.p, {
        editionId: f.edition.id,
        id: f.product.id,
        revision: f.product.revision,
        data: f.product.draft,
      }),
    ).rejects.toMatchObject({ code: 'CONFLICT' });
    await expect(
      foodCatalogue.saveFoodProduct(f.r.p, {
        editionId: f.edition.id,
        id: modified.id,
        revision: modified.revision,
        publish: true,
        data: modified.draft,
      }),
    ).rejects.toThrow('FOOD_REVIEW_REQUIRED');
    process.env.FOOD_MENU_ENABLED = 'false';
    expect((await foodCatalogue.publicFoodMenu(f.edition.id)).closed).toBe(true);
    expect((await getDb().select().from(s.foodProduct)).length).toBe(1);
  });
  it('serialises the last portion across independent connections and supports replay without a duplicate notification', async () => {
    const f = await foodFixture({ stock: 1 }),
      a = await account(),
      b = await account(),
      key = randomUUID();
    const results = await Promise.allSettled([
      foodOrders.reserveFood(a.p, f.input(key)),
      foodOrders.reserveFood(b.p, f.input()),
    ]);
    expect(results.filter((x) => x.status === 'fulfilled')).toHaveLength(1);
    expect(results.filter((x) => x.status === 'rejected')).toHaveLength(1);
    const winner = results[0].status === 'fulfilled' ? a : b;
    const row = (await foodOrders.ownFoodOrders(winner.p, f.edition.id))[0];
    const stored = (
      await getDb().select().from(s.foodReservation).where(eq(s.foodReservation.id, row.id))
    )[0];
    const again = await foodOrders.reserveFood(winner.p, f.input(stored.idempotencyKey));
    expect(again.id).toBe(row.id);
    expect(
      await getDb().select().from(s.notification).where(eq(s.notification.kind, 'food-reserved')),
    ).toHaveLength(1);
    await expect(
      foodOrders.reserveFood(winner.p, { ...f.input(stored.idempotencyKey), note: 'Changed' }),
    ).rejects.toMatchObject({ code: 'IDEMPOTENCY_CONFLICT' });
    await expect(
      foodCatalogue.saveFoodProduct(f.r.p, {
        editionId: f.edition.id,
        id: f.product.id,
        revision: f.product.revision,
        publish: true,
        data: { ...f.product.draft, stockTotal: 0 },
      }),
    ).rejects.toMatchObject({ code: 'FOOD_STOCK_BELOW_RESERVED' });
  });
  it('serialises the last slot, releases capacity on owner cancellation and rejects foreign UUID changes', async () => {
    const f = await foodFixture({ capacity: 1 }),
      a = await account(),
      b = await account();
    const result = await Promise.allSettled([
      foodOrders.reserveFood(a.p, f.input()),
      foodOrders.reserveFood(b.p, f.input()),
    ]);
    expect(result.filter((x) => x.status === 'fulfilled')).toHaveLength(1);
    const winner = result[0].status === 'fulfilled' ? a : b,
      loser = winner === a ? b : a;
    const row = (await foodOrders.ownFoodOrders(winner.p, f.edition.id))[0];
    await expect(
      foodOrders.cancelFood(loser.p, {
        editionId: f.edition.id,
        id: row.id,
        revision: row.revision,
        commandKey: randomUUID(),
      }),
    ).rejects.toMatchObject({ code: 'NOT_FOUND' });
    const cancelled = await foodOrders.cancelFood(winner.p, {
      editionId: f.edition.id,
      id: row.id,
      revision: row.revision,
      commandKey: randomUUID(),
    });
    expect(cancelled.state).toBe('cancelled');
    expect((await foodOrders.reserveFood(loser.p, f.input())).state).toBe('reserved');
    const another = await foodOrders.ownFoodOrders(loser.p, f.edition.id);
    expect(another).toHaveLength(1);
    await expect(
      foodCatalogue.saveFoodSlot(f.r.p, {
        editionId: f.edition.id,
        id: f.slot.id,
        revision: f.slot.revision,
        data: { ...f.slot.data, capacityPortions: 1 },
      }),
    ).resolves.toBeTruthy();
  });
  it('preserves snapshots, enforces product version and validates eligibility without creating any financial entry', async () => {
    const f = await foodFixture(),
      a = await account();
    const tables = [
      'financial_order',
      'order_item',
      'payment_transaction',
      'payment_allocation',
      'refund',
      'financial_adjustment',
      'ticket',
      'check_in_event',
    ];
    const before = await Promise.all(
      tables.map((t) =>
        getPool()
          .query('select count(*)::integer as n from ' + t)
          .then((r) => r.rows[0].n),
      ),
    );
    const reserved = await foodOrders.reserveFood(a.p, f.input());
    const edited = await foodCatalogue.saveFoodProduct(f.r.p, {
      editionId: f.edition.id,
      id: f.product.id,
      revision: f.product.revision,
      publish: true,
      data: { ...f.product.draft, indicativePriceCents: 999 },
    });
    expect(edited.publishedVersion).toBe(2);
    expect(
      (await foodOrders.ownFoodOrders(a.p, f.edition.id))[0].lines[0].snapshot
        .indicativeUnitPriceCents,
    ).toBe(321);
    await expect(foodOrders.reserveFood(a.p, f.input())).rejects.toMatchObject({
      code: 'FOOD_PRODUCT_UNAVAILABLE',
    });
    await foodCatalogue.saveFoodConfiguration(f.r.p, {
      editionId: f.edition.id,
      revision: f.config.revision,
      publish: true,
      data: { ...f.config.draft, eligibility: 'accepted-event-registration' },
    });
    await expect(
      foodOrders.reserveFood(a.p, {
        ...f.input(),
        lines: [{ productId: f.product.id, productVersion: 2, quantity: 1 }],
      }),
    ).rejects.toMatchObject({ code: 'FOOD_ELIGIBILITY_REQUIRED' });
    const after = await Promise.all(
      tables.map((t) =>
        getPool()
          .query('select count(*)::integer as n from ' + t)
          .then((r) => r.rows[0].n),
      ),
    );
    expect(after).toEqual(before);
    expect(reserved.reference).toMatch(/^R-(?:[A-F0-9]{4}-){2}[A-F0-9]{4}$/);
  });
  it('confirms drafts, modifies quantities transactionally and rejects capacity reductions below portions', async () => {
    const f = await foodFixture(),
      a = await account();
    const draft = await foodOrders.reserveFood(a.p, f.input(), true);
    expect(draft.state).toBe('draft');
    const update = {
      ...f.input(),
      id: draft.id,
      revision: draft.revision,
      commandKey: randomUUID(),
      lines: [{ productId: f.product.id, productVersion: 1, quantity: 3 }],
    };
    delete (update as Partial<typeof update>).idempotencyKey;
    const confirmed = await foodOrders.modifyFood(a.p, update);
    expect(confirmed.state).toBe('reserved');
    expect(confirmed.lines[0].quantity).toBe(3);
    expect((await foodOrders.modifyFood(a.p, update)).id).toBe(confirmed.id);
    await expect(
      foodCatalogue.saveFoodSlot(f.r.p, {
        editionId: f.edition.id,
        id: f.slot.id,
        revision: f.slot.revision,
        data: { ...f.slot.data, capacityPortions: 2 },
      }),
    ).rejects.toMatchObject({ code: 'FOOD_CAPACITY_BELOW_RESERVED' });
    await expect(
      foodCatalogue.saveFoodSlot(f.r.p, {
        editionId: f.edition.id,
        id: f.slot.id,
        revision: f.slot.revision,
        data: {
          ...f.slot.data,
          startsAt: new Date(Date.now() + 90000000).toISOString(),
          endsAt: new Date(Date.now() + 92000000).toISOString(),
        },
      }),
    ).rejects.toMatchObject({ code: 'FOOD_SLOT_HAS_RESERVATIONS' });
  });
  it('requires scoped effective MFA, atomically prepares bulk commands and makes collection idempotent', async () => {
    const f = await foodFixture(),
      staff = await account(),
      a = await account();
    await enableMfa(staff.c);
    staff.p = await staff.c.principal();
    await assignRole(f.r.p, {
      userId: staff.p.user.id,
      roleId: cateringRole,
      editionId: f.edition.id,
    });
    await expect(
      authorize(staff.p, 'finance.read', { editionId: f.edition.id }),
    ).rejects.toMatchObject({ code: 'FORBIDDEN' });
    await expect(authorize(staff.p, 'users.manage')).rejects.toMatchObject({ code: 'FORBIDDEN' });
    await expect(
      foodCatalogue.foodConfiguration(
        { ...staff.p, session: { ...staff.p.session, mfaVerifiedAt: null } },
        f.edition.id,
      ),
    ).rejects.toMatchObject({ code: 'MFA_REQUIRED' });
    const row = await foodOrders.reserveFood(a.p, f.input()),
      base = {
        editionId: f.edition.id,
        rows: [{ id: row.id, revision: 0 }],
        commandKey: randomUUID(),
      };
    await expect(
      foodOrders.kitchenCommand(staff.p, { ...base, action: 'ready' }),
    ).rejects.toMatchObject({ code: 'FOOD_INVALID_TRANSITION' });
    const prepared = await foodOrders.kitchenCommand(staff.p, { ...base, action: 'prepare' });
    expect(prepared[0].state).toBe('preparing');
    await expect(
      foodOrders.cancelFood(a.p, {
        editionId: f.edition.id,
        id: row.id,
        revision: 1,
        commandKey: randomUUID(),
      }),
    ).rejects.toMatchObject({ code: 'FOOD_CHANGE_CLOSED' });
    await foodOrders.kitchenCommand(staff.p, {
      ...base,
      rows: [{ id: row.id, revision: 1 }],
      commandKey: randomUUID(),
      action: 'ready',
    });
    const pickup = {
      ...base,
      rows: [{ id: row.id, revision: 2 }],
      commandKey: randomUUID(),
      action: 'collect',
    };
    const result = await Promise.all([
      foodOrders.kitchenCommand(staff.p, pickup),
      foodOrders.kitchenCommand(staff.p, pickup),
    ]);
    expect(result.flat().filter((x) => !x.alreadyApplied)).toHaveLength(1);
    expect((await foodOrders.ownFoodOrders(a.p, f.edition.id))[0].state).toBe('collected');
    const history = await getDb()
      .select()
      .from(s.foodReservationEvent)
      .where(
        and(
          eq(s.foodReservationEvent.reservationId, row.id),
          eq(s.foodReservationEvent.action, 'kitchen-collect'),
        ),
      );
    expect(history).toHaveLength(1);
    const other = await fixtureEdition(f.r, true);
    await expect(foodRead.kitchenOrders(staff.p, { editionId: other.id })).rejects.toMatchObject({
      code: 'FORBIDDEN',
    });
    const grant = (
      await getDb()
        .select()
        .from(s.roleAssignment)
        .where(
          and(
            eq(s.roleAssignment.userId, staff.p.user.id),
            eq(s.roleAssignment.roleId, cateringRole),
          ),
        )
    )[0];
    await removeRole(f.r.p, grant.id);
    await expect(
      foodRead.kitchenOrders(staff.p, { editionId: f.edition.id }),
    ).rejects.toMatchObject({ code: 'FORBIDDEN' });
  });
  it('guards HTTP origins, rejects financial input, minimises kitchen exports and closes real operations by default', async () => {
    const f = await foodFixture(),
      a = await account();
    expect((await foodHttp(a.c, 'reserve', { ...f.input(), paid: true })).status).toBe(400);
    const forged = new Request(origin + '/api/catering/reserve', {
      method: 'POST',
      headers: { ...Object.fromEntries(a.c.headers()), Origin: 'https://example.invalid' },
      body: JSON.stringify(f.input()),
    });
    expect(
      (await foodPost({ request: forged, params: { action: 'reserve' } } as never)).status,
    ).toBe(403);
    expect(
      (
        await foodHttp(a.c, 'command', {
          editionId: f.edition.id,
          rows: [{ id: randomUUID(), revision: 0 }],
          commandKey: randomUUID(),
          action: 'collect',
        })
      ).status,
    ).toBe(403);
    const reserved = await foodHttp(a.c, 'reserve', f.input());
    expect(reserved.status).toBe(200);
    const q = await foodRead.kitchenOrders(f.r.p, { editionId: f.edition.id });
    expect(q.total).toBe(1);
    expect(q.rows[0]).not.toHaveProperty('email');
    expect(q.rows[0]).not.toHaveProperty('firstName');
    expect(q.rows[0]).not.toHaveProperty('userId');
    const exported = await foodRead.exportKitchen(f.r.p, { editionId: f.edition.id }, 'en');
    expect(exported).toContain('Reference');
    expect(exported).not.toContain(a.email);
    expect(exported).not.toContain('Player Test');
    const publicRequest = new Request(origin + '/api/catering/menu?editionId=' + f.edition.id);
    expect(
      (
        await foodGet({
          request: publicRequest,
          url: new URL(publicRequest.url),
          params: { action: 'menu' },
        } as never)
      ).status,
    ).toBe(200);
    process.env.FOOD_RESERVATIONS_ENABLED = 'false';
    expect((await foodHttp(a.c, 'reserve', f.input())).status).toBe(409);
    process.env.FOOD_KITCHEN_ENABLED = 'false';
    await expect(
      foodOrders.kitchenCommand(f.r.p, {
        editionId: f.edition.id,
        rows: [{ id: q.rows[0].id, revision: 0 }],
        commandKey: randomUUID(),
        action: 'prepare',
      }),
    ).rejects.toMatchObject({ code: 'FOOD_KITCHEN_CLOSED' });
  });
});

describe('catering menu media and reservation boundaries', () => {
  it('keeps uploaded raster photos private until publication, strips EXIF and protects referenced files', async () => {
    const f = await foodFixture(),
      staff = await account();
    await enableMfa(staff.c);
    staff.p = await staff.c.principal();
    await assignRole(f.r.p, {
      userId: staff.p.user.id,
      roleId: cateringRole,
      editionId: f.edition.id,
    });
    const bytes = await sharp({
      create: { width: 640, height: 320, channels: 3, background: '#42e1dd' },
    })
      .jpeg()
      .withMetadata({ exif: { IFD0: { Artist: 'Fictional private metadata' } } })
      .toBuffer();
    const photo = await foodMedia.uploadFoodPhoto(staff.p, {
      editionId: f.edition.id,
      productId: f.product.id,
      alt: { fr: 'Photo fictive', en: 'Fictional photo' },
      bytes,
    });
    expect(photo.public).toBe(false);
    expect(
      (await sharp((await cmsMedia.readMedia(photo.id, staff.p)).bytes).metadata()).exif,
    ).toBeUndefined();
    await expect(cmsMedia.readMedia(photo.id)).rejects.toMatchObject({ code: 'NOT_FOUND' });
    await expect(
      foodMedia.uploadFoodPhoto(staff.p, {
        editionId: f.edition.id,
        productId: f.product.id,
        alt: photo.alt,
        bytes: Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"/>'),
      }),
    ).rejects.toMatchObject({ code: 'INVALID_FILE' });
    await expect(
      foodCatalogue.saveFoodProduct(staff.p, {
        editionId: f.edition.id,
        id: f.product.id,
        revision: f.product.revision,
        publish: true,
        data: { ...f.product.draft, photoId: photo.id },
      }),
    ).rejects.toMatchObject({ code: 'MEDIA_NOT_APPROVED' });
    await cmsMedia.publishMedia(staff.p, photo.id, {
      alt: photo.alt,
      public: true,
      rightsReference: 'Fictional generated fixture; test only',
    });
    const published = await foodCatalogue.saveFoodProduct(staff.p, {
      editionId: f.edition.id,
      id: f.product.id,
      revision: f.product.revision,
      publish: true,
      data: { ...f.product.draft, photoId: photo.id },
    });
    expect((await cmsMedia.readMedia(photo.id)).mime).toBe('image/webp');
    await expect(cmsMedia.deleteMedia(staff.p, photo.id)).rejects.toMatchObject({
      code: 'MEDIA_REFERENCED',
    });
    await expect(
      cmsMedia.publishMedia(staff.p, photo.id, {
        alt: photo.alt,
        public: false,
        rightsReference: 'Fictional',
      }),
    ).rejects.toMatchObject({ code: 'MEDIA_REFERENCED' });
    const other = await fixtureEdition(f.r, true);
    await expect(foodMedia.foodPhotos(staff.p, other.id)).rejects.toMatchObject({
      code: 'FORBIDDEN',
    });
    await expect(
      foodCatalogue.saveFoodProduct(f.r.p, {
        editionId: other.id,
        publish: true,
        data: { ...published.draft, categoryId: null, photoId: photo.id },
      }),
    ).rejects.toMatchObject({ code: 'INVALID_MEDIA' });
    process.env.FOOD_MENU_ENABLED = 'false';
    await expect(cmsMedia.readMedia(photo.id)).rejects.toMatchObject({ code: 'NOT_FOUND' });
  });
  it('enforces combined variant stock and per-user limits and never considers a draft as held inventory', async () => {
    const f = await foodFixture({ stock: 5 }),
      a = await account(),
      b = await account(),
      variant = randomUUID(),
      option = randomUUID();
    const p = await foodCatalogue.saveFoodProduct(f.r.p, {
      editionId: f.edition.id,
      id: f.product.id,
      revision: f.product.revision,
      publish: true,
      data: {
        ...f.product.draft,
        maxPerUser: 2,
        variants: [
          {
            id: variant,
            title: { fr: 'Variante fictive', en: 'Fictional variant' },
            stockTotal: 2,
            price: { mode: 'inherit', cents: null },
          },
        ],
        optionGroups: [
          {
            id: randomUUID(),
            title: { fr: 'Option fictive', en: 'Fictional option' },
            minChoices: 1,
            maxChoices: 1,
            choices: [
              {
                id: option,
                title: { fr: 'Choix fictif', en: 'Fictional choice' },
                extraIndicativeCents: 50,
              },
            ],
          },
        ],
      },
    });
    const input = (quantity: number) => ({
      ...f.input(),
      lines: [
        { productId: p.id, productVersion: 2, variantId: variant, optionIds: [option], quantity },
      ],
    });
    const draft = await foodOrders.reserveFood(a.p, input(2), true);
    expect(draft.state).toBe('draft');
    const order = await foodOrders.reserveFood(a.p, input(2));
    expect(order.lines[0].snapshot.indicativeUnitPriceCents).toBe(371);
    await expect(foodOrders.reserveFood(a.p, input(1))).rejects.toMatchObject({
      code: 'FOOD_USER_LIMIT',
    });
    await expect(foodOrders.reserveFood(b.p, input(1))).rejects.toMatchObject({
      code: 'FOOD_OUT_OF_STOCK',
    });
    await foodOrders.cancelFood(a.p, {
      editionId: f.edition.id,
      id: order.id,
      revision: 0,
      commandKey: randomUUID(),
    });
    expect((await foodOrders.reserveFood(b.p, input(1))).state).toBe('reserved');
  });
  it('rolls back a mixed-invalid bulk transition and retains stock when already-prepared food is cancelled', async () => {
    const f = await foodFixture({ stock: 2 }),
      a = await account();
    const first = await foodOrders.reserveFood(a.p, f.input()),
      second = await foodOrders.reserveFood(a.p, f.input());
    await expect(
      foodOrders.kitchenCommand(f.r.p, {
        editionId: f.edition.id,
        rows: [
          { id: first.id, revision: 0 },
          { id: randomUUID(), revision: 0 },
        ],
        action: 'prepare',
        commandKey: randomUUID(),
      }),
    ).rejects.toMatchObject({ code: 'NOT_FOUND' });
    expect(
      (await foodOrders.ownFoodOrders(a.p, f.edition.id)).every((r) => r.state === 'reserved'),
    ).toBe(true);
    await foodOrders.kitchenCommand(f.r.p, {
      editionId: f.edition.id,
      rows: [{ id: first.id, revision: 0 }],
      action: 'prepare',
      commandKey: randomUUID(),
    });
    await foodOrders.kitchenCommand(f.r.p, {
      editionId: f.edition.id,
      rows: [{ id: first.id, revision: 1 }],
      action: 'cancel',
      reason: 'Fictional kitchen cancellation',
      commandKey: randomUUID(),
    });
    await expect(foodOrders.reserveFood(a.p, f.input())).rejects.toMatchObject({
      code: 'FOOD_OUT_OF_STOCK',
    });
    await foodOrders.cancelFood(a.p, {
      editionId: f.edition.id,
      id: second.id,
      revision: 0,
      commandKey: randomUUID(),
    });
    expect((await foodOrders.reserveFood(a.p, f.input())).state).toBe('reserved');
  });
});

describe('catering duplication is structure-only', () => {
  it('copies drafts with new resource IDs and closed defaults, without orders, slots, photos or old roles', async () => {
    const f = await foodFixture(),
      a = await account();
    await foodOrders.reserveFood(a.p, f.input());
    const result = await cms.duplicateEdition(f.r.p, f.edition.id, {
      name: 'Fictional duplicate menu',
      slug: 'food-copy-' + randomUUID(),
      year: 2029,
      include: ['catering'],
    });
    const categories = await getDb()
        .select()
        .from(s.foodCategory)
        .where(eq(s.foodCategory.editionId, result.id)),
      products = await getDb()
        .select()
        .from(s.foodProduct)
        .where(eq(s.foodProduct.editionId, result.id));
    expect(categories).toHaveLength(1);
    expect(products).toHaveLength(1);
    expect(categories[0].id).not.toBe(f.category.id);
    expect(products[0].id).not.toBe(f.product.id);
    expect(products[0].draft.categoryId).toBe(categories[0].id);
    expect(products[0].published).toBeNull();
    expect(products[0].draft).toMatchObject({
      photoId: null,
      allergensConfirmed: false,
      stockMode: 'unconfigured',
      stockTotal: null,
      indicativePriceCents: null,
      slotIds: [],
      allSlots: false,
      available: false,
    });
    const [config] = await getDb()
      .select()
      .from(s.foodConfiguration)
      .where(eq(s.foodConfiguration.editionId, result.id));
    expect(config.published).toBeNull();
    expect(config.draft).toMatchObject({
      menuPublished: false,
      reservationsEnabled: false,
      kitchenEnabled: false,
    });
    expect(
      await getDb().select().from(s.foodSlot).where(eq(s.foodSlot.editionId, result.id)),
    ).toHaveLength(0);
    expect(
      await getDb()
        .select()
        .from(s.foodReservation)
        .where(eq(s.foodReservation.editionId, result.id)),
    ).toHaveLength(0);
    expect(
      await getDb()
        .select()
        .from(s.roleAssignment)
        .where(
          and(eq(s.roleAssignment.editionId, result.id), eq(s.roleAssignment.roleId, cateringRole)),
        ),
    ).toHaveLength(0);
  });
});

describe('catering publication and contextual user record', () => {
  it('shows sold-out products as unavailable and archived editions as read-only', async () => {
    const f = await foodFixture({ stock: 0 }),
      a = await account();
    const menu = await foodCatalogue.publicFoodMenu(f.edition.id);
    expect(menu.closed).toBe(false);
    expect(menu.products[0].available).toBe(false);
    await cms.transition(f.r.p, f.edition.id, 'archive', f.edition.revision);
    const archive = await foodCatalogue.publicFoodMenu(f.edition.id);
    expect(archive.closed).toBe(false);
    expect(archive.reservationsOpen).toBe(false);
    await expect(foodOrders.reserveFood(a.p, f.input())).rejects.toMatchObject({
      code: 'NOT_FOUND',
    });
  });
  it('includes catering-only participants in their edition record without widening to another edition or exposing contacts', async () => {
    const f = await foodFixture(),
      a = await account(),
      c = await account();
    await enableMfa(c.c);
    c.p = await c.c.principal();
    await assignRole(f.r.p, {
      userId: c.p.user.id,
      roleId: baseRoles.comitee,
      editionId: f.edition.id,
    });
    const order = await foodOrders.reserveFood(a.p, f.input());
    const record = await userRecord(c.p, { userId: a.p.user.id, editionId: f.edition.id });
    expect(record.privateProfile).toBeNull();
    expect(record.catering.rows).toHaveLength(1);
    expect(record.catering.rows![0].id).toBe(order.id);
    expect((await queryUsers(c.p, { editionId: f.edition.id, q: a.email })).rows).toHaveLength(0);
    const nickname = 'FoodOnly-' + randomUUID();
    expect(
      (
        await a.c.account('profile', {
          firstName: 'Fictional',
          lastName: 'Player',
          language: 'fr',
          nickname,
        })
      ).status,
    ).toBe(200);
    const listing = await queryUsers(c.p, { editionId: f.edition.id, q: nickname });
    expect(listing.rows.some((r) => r.id === a.p.user.id)).toBe(true);
    const other = await fixtureEdition(f.r, true);
    await expect(
      userRecord(c.p, { userId: a.p.user.id, editionId: other.id }),
    ).rejects.toMatchObject({ code: 'FORBIDDEN' });
    await expect(foodMedia.foodPhotos(f.r.p, f.edition.id, randomUUID())).rejects.toMatchObject({
      code: 'INVALID_SCOPE',
    });
  });
});
