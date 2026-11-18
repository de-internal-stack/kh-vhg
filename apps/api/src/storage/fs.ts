import { createReadStream } from 'node:fs';
import { mkdir, rename, stat, unlink, writeFile, readFile } from 'node:fs/promises';
import path from 'node:path';
import { randomUUID } from 'node:crypto';
import { assertSafeKey, type ObjectStorage, type StoredObject } from './index.js';

/** Local-disk driver (single-node deployments / tests). Writes are atomic (tmp + rename). */
export class FsStorage implements ObjectStorage {
  readonly driver = 'fs';
  private root: string;
  constructor(root: string) {
    this.root = path.resolve(root);
  }
  private p(key: string) {
    assertSafeKey(key);
    const full = path.resolve(this.root, key);
    if (!full.startsWith(this.root + path.sep)) throw new Error('Path traversal');
    return full;
  }
  async init() {
    await mkdir(this.root, { recursive: true });
  }
  async put(key: string, body: Buffer, contentType: string) {
    const full = this.p(key);
    await mkdir(path.dirname(full), { recursive: true });
    const tmp = `${full}.${randomUUID()}.tmp`;
    await writeFile(tmp, body);
    await writeFile(`${tmp}.meta`, JSON.stringify({ contentType }));
    await rename(`${tmp}.meta`, `${full}.meta`);
    await rename(tmp, full);
  }
  async get(key: string): Promise<StoredObject | null> {
    const full = this.p(key);
    try {
      const st = await stat(full);
      let contentType = 'application/octet-stream';
      try {
        contentType = JSON.parse(await readFile(`${full}.meta`, 'utf8')).contentType;
      } catch { /* default */ }
      return { body: createReadStream(full), size: st.size, contentType };
    } catch {
      return null;
    }
  }
  async exists(key: string) {
    try {
      await stat(this.p(key));
      return true;
    } catch {
      return false;
    }
  }
  async delete(key: string) {
    const full = this.p(key);
    await unlink(full).catch(() => undefined);
    await unlink(`${full}.meta`).catch(() => undefined);
  }
  async ping() {
    try {
      await stat(this.root);
      return true;
    } catch {
      return false;
    }
  }
}
