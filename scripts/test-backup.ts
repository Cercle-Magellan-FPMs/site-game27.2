import { execFileSync } from 'node:child_process';
import { mkdtemp, chmod, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Pool } from 'pg';
const source = new URL(process.env.TEST_DATABASE_URL || '');
if (!source.pathname.endsWith('/game_test'))
  throw new Error('Only game_test can be used for the restoration rehearsal');
const folder = await mkdtemp(join(tmpdir(), 'game-backup-test-'));
await chmod(folder, 0o700);
const identity = join(folder, 'identity.txt');
execFileSync('age-keygen', ['-o', identity], { stdio: 'pipe' });
await chmod(identity, 0o600);
const recipient = execFileSync('age-keygen', ['-y', identity], { encoding: 'utf8' }).trim();
const restored = 'game_restore_' + Date.now();
const pool = new Pool({ connectionString: source.toString(), max: 1 });
await pool.query(`create database "${restored}"`);
const target = new URL(source);
target.pathname = '/' + restored;
const file = join(folder, 'test.age');
const env = {
  ...process.env,
  AGE_RECIPIENT: recipient,
  AGE_IDENTITY_FILE: identity,
  BACKUP_DATABASE_URL: source.toString(),
  RESTORE_DATABASE_URL: target.toString(),
};
try {
  execFileSync(process.execPath, ['--import', 'tsx', 'scripts/backup.ts', 'create', file], {
    env,
    stdio: 'pipe',
  });
  execFileSync(process.execPath, ['--import', 'tsx', 'scripts/backup.ts', 'restore', file], {
    env,
    stdio: 'pipe',
  });
  const check = new Pool({ connectionString: target.toString(), max: 1 });
  try {
    const tables = await pool.query<{ tablename: string }>(
      "select tablename from pg_tables where schemaname='public' order by tablename",
    );
    for (const { tablename: table } of tables.rows) {
      if (!/^[a-z_]+$/.test(table)) throw new Error('Unexpected table name');
      const a = await pool.query(`select count(*)::int n from "${table}"`),
        b = await check.query(`select count(*)::int n from "${table}"`);
      if (a.rows[0].n !== b.rows[0].n) throw new Error('Restored counts differ');
    }
  } finally {
    await check.end();
  }
  console.log(
    'Encrypted backup and real PostgreSQL restoration verified; all application table counts match.',
  );
} finally {
  await pool.query(`drop database "${restored}"`);
  await pool.end();
  await rm(folder, { recursive: true, force: true });
}
