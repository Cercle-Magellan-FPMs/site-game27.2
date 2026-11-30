import { execFileSync } from 'node:child_process';
import { mkdtemp, chmod, readdir, readFile, rm } from 'node:fs/promises';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { createHash } from 'node:crypto';
if (process.env.APP_ENV !== 'test' || !process.env.MEDIA_STORAGE_DIR)
  throw Error('Isolated test media required');
const dir = await mkdtemp(join(tmpdir(), 'game-media-backup-test-'));
await chmod(dir, 0o700);
const key = join(dir, 'identity'),
  archive = join(dir, 'media.age'),
  restore = join(dir, 'game_media_restore_fixture');
execFileSync('age-keygen', ['-o', key], { stdio: 'pipe' });
await chmod(key, 0o600);
const recipient = execFileSync('age-keygen', ['-y', key], { encoding: 'utf8' }).trim();
const env = {
  ...process.env,
  AGE_RECIPIENT: recipient,
  AGE_IDENTITY_FILE: key,
  MEDIA_RESTORE_DIR: restore,
};
try {
  for (const mode of ['create', 'restore'])
    execFileSync(process.execPath, ['--import', 'tsx', 'scripts/media-backup.ts', mode, archive], {
      env,
      stdio: 'pipe',
    });
  const files = await readdir(process.env.MEDIA_STORAGE_DIR);
  const restored = await readdir(restore);
  if (files.sort().join() !== restored.sort().join()) throw Error('Restored file set differs');
  for (const file of files) {
    const a = createHash('sha256')
        .update(await readFile(join(process.env.MEDIA_STORAGE_DIR, file)))
        .digest('hex'),
      b = createHash('sha256')
        .update(await readFile(join(restore, file)))
        .digest('hex');
    if (a !== b) throw Error('Restored checksum differs');
  }
  console.log('Encrypted media restoration verified by file set and SHA-256.');
} finally {
  await rm(dir, { recursive: true, force: true });
}
