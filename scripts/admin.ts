import { randomBytes, randomUUID, createHash } from 'node:crypto';
import { readFile, writeFile, stat } from 'node:fs/promises';
import { and, eq, gt, sql } from 'drizzle-orm';
import { z } from 'zod';
import { getDb, closePool } from '../src/server/db';
import * as s from '../src/server/db/schema';
import { baseRoles } from '../src/server/db/resource-ids';
const args = process.argv.slice(2);
const action = args.shift();
const option = (name: string) => {
  const i = args.indexOf('--' + name);
  if (i < 0 || !args[i + 1]) throw new Error('Missing --' + name);
  return args[i + 1];
};
const hash = (v: string) => createHash('sha256').update(v).digest('hex');
const db = getDb();
async function consume(tx: Parameters<Parameters<typeof db.transaction>[0]>[0], purpose: string) {
  const tokenFile = option('token-file');
  if ((await stat(tokenFile)).mode & 0o077) throw new Error('CLI token file must have mode 600');
  const token = (await readFile(tokenFile, 'utf8')).trim();
  const rows = await tx
    .delete(s.verification)
    .where(
      and(
        eq(s.verification.identifier, purpose),
        eq(s.verification.value, hash(token)),
        gt(s.verification.expiresAt, new Date()),
      ),
    )
    .returning();
  if (rows.length !== 1) throw new Error('Invalid, expired or used CLI token');
}
try {
  if (action === 'prepare-bootstrap' || action === 'prepare-recovery') {
    const token = randomBytes(32).toString('base64url');
    const purpose = action === 'prepare-bootstrap' ? 'bootstrap-superadmin' : 'recover-mfa';
    await db.transaction(async (tx) => {
      await tx.execute(sql`select pg_advisory_xact_lock(270027)`);
      const roots = await tx
        .select()
        .from(s.roleAssignment)
        .where(eq(s.roleAssignment.roleId, baseRoles.superadmin));
      if (action === 'prepare-bootstrap' && roots.length)
        throw new Error('A superadministrator already exists');
      await tx.delete(s.verification).where(eq(s.verification.identifier, purpose));
      await tx.insert(s.verification).values({
        id: randomUUID(),
        identifier: purpose,
        value: hash(token),
        expiresAt: new Date(Date.now() + 15 * 60000),
      });
    });
    await writeFile(option('output'), token + '\n', { mode: 0o600, flag: 'wx' });
    console.log('Ephemeral CLI token written to protected output file; expires in 15 minutes.');
  } else if (action === 'bootstrap') {
    const email = z.email().parse(option('email')).toLowerCase();
    await db.transaction(async (tx) => {
      await tx.execute(sql`select pg_advisory_xact_lock(270027)`);
      const roots = await tx
        .select()
        .from(s.roleAssignment)
        .where(eq(s.roleAssignment.roleId, baseRoles.superadmin));
      if (roots.length) throw new Error('A superadministrator already exists');
      const [user] = await tx.select().from(s.user).where(eq(s.user.email, email));
      if (!user || !user.emailVerified || user.disabledAt)
        throw new Error('An existing active verified account is required');
      await consume(tx, 'bootstrap-superadmin');
      await tx
        .insert(s.roleAssignment)
        .values({ userId: user.id, roleId: baseRoles.superadmin, scope: 'platform' });
      await tx.insert(s.auditEvent).values({
        actorId: 'cli:bootstrap',
        targetUserId: user.id,
        action: 'superadmin.initialized',
        resourceId: user.id,
      });
    });
    console.log(
      'Superadministrator assigned. MFA enrollment and verified session are required before administration.',
    );
  } else if (action === 'invite-test') {
    const email = z.email().parse(option('email')).toLowerCase();
    if (!email.endsWith('@example.invalid'))
      throw new Error('Only fictional @example.invalid test accounts are allowed');
    const token = randomBytes(32).toString('base64url');
    await db.transaction(async (tx) => {
      await tx.delete(s.verification).where(eq(s.verification.identifier, 'test-invite:' + email));
      await tx.insert(s.verification).values({
        id: randomUUID(),
        identifier: 'test-invite:' + email,
        value: hash(token),
        expiresAt: new Date(Date.now() + 24 * 3600000),
      });
    });
    await writeFile(
      option('output'),
      `${process.env.BETTER_AUTH_URL}/fr/account/signup/#invite=${token}\n`,
      { mode: 0o600, flag: 'wx' },
    );
    console.log('Test invitation saved privately; one use, 24 hours.');
  } else if (action === 'recover-mfa') {
    const id = z.uuid().parse(option('user-id'));
    await db.transaction(async (tx) => {
      await tx.execute(sql`select pg_advisory_xact_lock(270027)`);
      const [u] = await tx.select().from(s.user).where(eq(s.user.id, id));
      if (!u || !u.emailVerified) throw new Error('Verified identity required');
      await consume(tx, 'recover-mfa');
      await tx.delete(s.twoFactor).where(eq(s.twoFactor.userId, id));
      await tx.delete(s.session).where(eq(s.session.userId, id));
      await tx.update(s.user).set({ twoFactorEnabled: false }).where(eq(s.user.id, id));
      await tx.insert(s.auditEvent).values({
        actorId: 'cli:recovery',
        targetUserId: id,
        action: 'user.reset-mfa',
        resourceId: id,
      });
    });
    console.log(
      'MFA reset and sessions revoked. Re-enrollment and second-factor verification remain mandatory.',
    );
  } else
    throw new Error(
      'Commands: prepare-bootstrap, bootstrap, invite-test, prepare-recovery, recover-mfa',
    );
} catch (error) {
  console.error(error instanceof Error ? error.message : 'CLI operation failed');
  process.exitCode = 1;
} finally {
  await closePool();
}
