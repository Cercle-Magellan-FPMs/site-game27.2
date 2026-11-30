import { spawn } from 'node:child_process';
import { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import { createWriteStream } from 'node:fs';
import { readdir, lstat, readFile, writeFile, mkdir, unlink } from 'node:fs/promises';
import path from 'node:path';
import { createHash } from 'node:crypto';
const mode = process.argv[2],
  file = process.argv[3],
  root = path.resolve(process.env.MEDIA_STORAGE_DIR || 'data/media');
const pattern = /^[0-9a-f-]{36}(?:-thumb)?\.(webp|pdf)$/;
const maxFile = 10 * 1024 * 1024,
  maxTotal = 1024 * 1024 * 1024;
function exited(child: ReturnType<typeof spawn>) {
  return new Promise<void>((resolve, reject) => {
    child.once('error', () => reject(Error('age unavailable')));
    child.once('exit', (c) =>
      c === 0 ? resolve() : reject(Error('Encrypted media operation failed')),
    );
    child.stderr?.resume();
  });
}
async function* records() {
  yield JSON.stringify({ format: 'game-media-v1' }) + '\n';
  let total = 0,
    count = 0;
  for (const key of (await readdir(root)).sort()) {
    if (!pattern.test(key)) throw Error('Unexpected storage entry');
    const info = await lstat(path.join(root, key));
    if (!info.isFile() || info.isSymbolicLink() || info.size > maxFile || ++count > 10000)
      throw Error('Unsafe media entry');
    total += info.size;
    if (total > maxTotal) throw Error('Media backup limit exceeded');
    const bytes = await readFile(path.join(root, key));
    yield (
      JSON.stringify({
        key,
        sha256: createHash('sha256').update(bytes).digest('hex'),
        data: bytes.toString('base64'),
      }) + '\n'
    );
  }
}
try {
  if (!file || !['create', 'restore'].includes(mode))
    throw Error('Usage: media-backup create|restore /private/archive.age');
  if (mode === 'create') {
    if (!process.env.AGE_RECIPIENT) throw Error('AGE_RECIPIENT required');
    const age = spawn('age', ['-r', process.env.AGE_RECIPIENT], {
      stdio: ['pipe', 'pipe', 'pipe'],
    });
    const finished = exited(age);
    let created = false;
    const output = createWriteStream(file, { mode: 0o600, flags: 'wx' });
    output.once('open', () => (created = true));
    try {
      await Promise.all([
        pipeline(Readable.from(records()), age.stdin!),
        pipeline(age.stdout!, output),
        finished,
      ]);
    } catch (e) {
      age.kill();
      if (created) await unlink(file).catch(() => {});
      throw e;
    }
    console.log('Encrypted media backup created; scheduling and off-site storage remain separate.');
  } else {
    const destination = path.resolve(process.env.MEDIA_RESTORE_DIR || ''),
      identity = process.env.AGE_IDENTITY_FILE;
    if (!identity || (await lstat(identity)).mode & 0o077)
      throw Error('Private age identity required');
    if (destination === root || !path.basename(destination).startsWith('game_media_restore_'))
      throw Error('Separate game_media_restore_* destination required');
    await mkdir(destination, { mode: 0o700, recursive: true });
    if ((await lstat(destination)).isSymbolicLink() || (await readdir(destination)).length)
      throw Error('Restore destination must be an empty directory');
    const age = spawn('age', ['-d', '-i', identity, file], { stdio: ['ignore', 'pipe', 'pipe'] });
    const finished = exited(age);
    let buffer = '',
      first = true,
      total = 0,
      count = 0;
    async function line(value: string) {
      const record = JSON.parse(value);
      if (first) {
        first = false;
        if (record.format !== 'game-media-v1') throw Error('Invalid archive format');
        return;
      }
      if (
        !pattern.test(record.key) ||
        typeof record.data !== 'string' ||
        typeof record.sha256 !== 'string' ||
        ++count > 10000
      )
        throw Error('Invalid archive entry');
      const bytes = Buffer.from(record.data, 'base64');
      total += bytes.length;
      if (
        bytes.length > maxFile ||
        total > maxTotal ||
        createHash('sha256').update(bytes).digest('hex') !== record.sha256
      )
        throw Error('Invalid archive checksum or size');
      await writeFile(path.join(destination, record.key), bytes, { mode: 0o600, flag: 'wx' });
    }
    try {
      for await (const chunk of age.stdout!) {
        buffer += chunk.toString('utf8');
        if (buffer.length > maxFile * 1.5) throw Error('Archive record too large');
        let index;
        while ((index = buffer.indexOf('\n')) !== -1) {
          await line(buffer.slice(0, index));
          buffer = buffer.slice(index + 1);
        }
      }
      if (buffer || first) throw Error('Truncated media archive');
      await finished;
    } catch (e) {
      age.kill();
      await finished.catch(() => {});
      throw e;
    }
    console.log('Media restored to separate directory; checksums verified.');
  }
} catch (e) {
  console.error(e instanceof Error ? e.message : 'Media backup failed');
  process.exitCode = 1;
}
