import { readFile, mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { createHash } from 'node:crypto';
const entries = JSON.parse(await readFile(new URL('../src/server/badges/fonts.json', import.meta.url), 'utf8'));
const root = path.resolve('.cache/badge-fonts');
await mkdir(root, { recursive: true });
for (const entry of entries) {
  if(!/^[a-z0-9-]+[.](ttf|otf|txt)$/.test(entry.name) || !/^[a-f0-9]{64}$/.test(entry.sha256) || entry.bytes<1 || entry.bytes>24*1024*1024)throw Error('Invalid font manifest entry');
  const destination = path.join(root, entry.name);
  const valid = bytes => bytes.length === entry.bytes && createHash('sha256').update(bytes).digest('hex') === entry.sha256;
  try { if (valid(await readFile(destination))) continue; } catch {}
  const url = new URL(entry.url);
  if (url.protocol !== 'https:' || url.hostname !== 'raw.githubusercontent.com') throw Error('Invalid font source');
  const response = await fetch(url, { signal: AbortSignal.timeout(60000), redirect: 'error' });
  if (!response.ok) throw Error('Font download failed');
  const bytes = Buffer.from(await response.arrayBuffer());
  if (!valid(bytes)) throw Error('Font checksum mismatch');
  await writeFile(destination, bytes);
}
console.log('Pinned PDF fonts and licences verified; no runtime network dependency');
