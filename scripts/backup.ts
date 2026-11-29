import { spawn } from 'node:child_process';
import { pipeline } from 'node:stream/promises';
import { createReadStream, createWriteStream } from 'node:fs';
import { stat } from 'node:fs/promises';
import { Pool } from 'pg';
import path from 'node:path';
const mode = process.argv[2];
const file = process.argv[3];
if (!file || !['create', 'restore'].includes(mode)) {
  console.error('Usage: npm run backup -- create|restore /private/path/archive.age');
  process.exit(1);
}
function privateUrl(value: string | undefined) {
  try {
    return new URL(value || '');
  } catch {
    throw new Error('A valid private PostgreSQL URL is required');
  }
}
const url = privateUrl(
  mode === 'create' ? process.env.BACKUP_DATABASE_URL : process.env.RESTORE_DATABASE_URL,
);
if (!['postgres:', 'postgresql:'].includes(url.protocol))
  throw new Error('PostgreSQL URL required');
const database = decodeURIComponent(url.pathname.slice(1));
if (mode === 'restore' && !database.startsWith('game_restore_'))
  throw new Error('Restore target must be a separate game_restore_* database');
const env = {
  ...process.env,
  PGHOST: url.hostname,
  PGPORT: url.port || '5432',
  PGUSER: decodeURIComponent(url.username),
  PGPASSWORD: decodeURIComponent(url.password),
  PGDATABASE: database,
};
const pg = (name: string) =>
  process.env.PG_BIN_DIR ? path.join(process.env.PG_BIN_DIR, name) : name;
const exited = (child: ReturnType<typeof spawn>) =>
  new Promise<void>((resolve, reject) => {
    child.once('error', () => reject(new Error('Required backup tool unavailable')));
    child.once('exit', (code) =>
      code === 0 ? resolve() : reject(new Error('Backup/restore subprocess failed')),
    );
    child.stderr?.resume();
  });
try {
  if (mode === 'create') {
    if (!process.env.AGE_RECIPIENT)
      throw new Error('AGE_RECIPIENT required; no unencrypted fallback');
    const dump = spawn(pg('pg_dump'), ['--format=custom', '--no-owner', '--no-privileges'], {
      env,
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    const age = spawn('age', ['-r', process.env.AGE_RECIPIENT], {
      stdio: ['pipe', 'pipe', 'pipe'],
    });
    try {
      await Promise.all([
        pipeline(dump.stdout, age.stdin),
        pipeline(age.stdout, createWriteStream(file, { mode: 0o600, flags: 'wx' })),
        exited(dump),
        exited(age),
      ]);
    } catch (e) {
      dump.kill();
      age.kill();
      throw e;
    }
    console.log(
      'Encrypted backup created. Off-site delivery and scheduling must be configured separately.',
    );
  } else {
    const identity = process.env.AGE_IDENTITY_FILE;
    if (!identity || (await stat(identity)).mode & 0o077)
      throw new Error('A private age identity file with mode 600 is required');
    const pool = new Pool({ connectionString: url.toString(), max: 1 });
    try {
      const r = await pool.query(
        "select count(*)::int n from information_schema.tables where table_schema='public'",
      );
      if (r.rows[0].n !== 0) throw new Error('Restore target is not empty');
    } finally {
      await pool.end();
    }
    const age = spawn('age', ['-d', '-i', identity], { stdio: ['pipe', 'pipe', 'pipe'] });
    const restore = spawn(
      pg('pg_restore'),
      ['--exit-on-error', '--no-owner', '--no-privileges', '--dbname', database],
      { env, stdio: ['pipe', 'ignore', 'pipe'] },
    );
    try {
      await Promise.all([
        pipeline(createReadStream(file), age.stdin),
        pipeline(age.stdout, restore.stdin),
        exited(age),
        exited(restore),
      ]);
    } catch (e) {
      age.kill();
      restore.kill();
      throw e;
    }
    console.log(
      'Restoration completed in separate test database. Verify application data before any promotion.',
    );
  }
} catch (error) {
  console.error(error instanceof Error ? error.message : 'Backup operation failed');
  process.exitCode = 1;
}
