import { mkdir, readFile, writeFile, unlink, stat } from 'node:fs/promises';
import path from 'node:path';
import { constants } from 'node:fs';
import { access } from 'node:fs/promises';
export const mediaRoot = () => path.resolve(process.env.MEDIA_STORAGE_DIR || 'data/media');
export interface MediaStorage {
  put(key: string, bytes: Uint8Array): Promise<void>;
  get(key: string): Promise<Buffer>;
  remove(key: string): Promise<void>;
}
const keyPath = (key: string) => {
  if (!/^[0-9a-f-]{36}(?:-thumb)?\.(webp|pdf)$/.test(key)) throw Error('INVALID_STORAGE_KEY');
  return path.join(mediaRoot(), key);
};
const builtins = new Set(['game27-poster.webp', 'game-logo.svg']);
export const localStorage: MediaStorage = {
  async put(key, bytes) {
    await mkdir(mediaRoot(), { recursive: true, mode: 0o700 });
    await writeFile(keyPath(key), bytes, { flag: 'wx', mode: 0o600 });
  },
  async get(key) {
    if (key.startsWith('builtin:')) {
      const name = key.slice(8);
      if (!builtins.has(name)) throw Error('INVALID_STORAGE_KEY');
      const base = process.env.NODE_ENV === 'production' ? 'dist/client/images' : 'public/images';
      return readFile(path.resolve(base, name));
    }
    return readFile(keyPath(key));
  },
  async remove(key) {
    if (!key.startsWith('builtin:'))
      await unlink(keyPath(key)).catch((e) => {
        if (e.code !== 'ENOENT') throw e;
      });
  },
};
export async function storageReady() {
  try {
    await mkdir(mediaRoot(), { recursive: true, mode: 0o700 });
    await access(mediaRoot(), constants.W_OK);
    return (await stat(mediaRoot())).isDirectory();
  } catch {
    return false;
  }
}
