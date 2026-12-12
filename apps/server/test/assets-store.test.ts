import { randomBytes } from 'node:crypto';
import { mkdtempSync, readdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterEach, describe, expect, it } from 'vitest';
import { synthesizePng } from '@minkai/providers';
import sharp from 'sharp';
import type { Asset } from '@minkai/shared';
import { AssetStore } from '../src/assets/store.js';
import { openDb, type Db } from '../src/db/index.js';
import { runMigrations } from '../src/db/migrate.js';
import { jobs } from '../src/db/schema.js';
import { AppError } from '../src/errors.js';

const migrations = fileURLToPath(new URL('../drizzle', import.meta.url));
let dir: string | undefined;
let close: (() => void) | undefined;

async function makeStore(maxBytes?: number): Promise<{ store: AssetStore; db: Db; root: string }> {
  const { db, client } = openDb(':memory:');
  await runMigrations(db, migrations);
  dir = mkdtempSync(join(tmpdir(), 'minkai-assets-'));
  close = () => client.close();
  return { store: new AssetStore(dir, db, maxBytes), db, root: dir };
}

afterEach(() => {
  close?.();
  close = undefined;
  if (dir) rmSync(dir, { recursive: true, force: true });
  dir = undefined;
});

function png(seed: number, size = 32): Uint8Array {
  return synthesizePng({ width: size, height: size, seed, prompt: 'store probe' });
}

async function seedJob(db: Db, id: string): Promise<void> {
  const now = new Date().toISOString();
  await db.insert(jobs).values({ id, capability: 'text-to-image', createdAt: now, updatedAt: now });
}

function countFiles(root: string, suffix: string): number {
  return readdirSync(join(root, 'assets'), { recursive: true })
    .map(String)
    .filter((file) => file.endsWith(suffix)).length;
}

describe('AssetStore', () => {
  it('saves an image and reads the bytes back', async () => {
    const { store, db } = await makeStore();
    await seedJob(db, 'j1');
    const data = png(1);
    const asset = await store.save({
      kind: 'image',
      mimeType: 'image/png',
      data,
      jobId: 'j1',
      width: 32,
      height: 32,
    });
    expect(asset.bytes).toBe(data.byteLength);
    expect(asset.jobId).toBe('j1');
    expect(store.readBytes(asset).equals(Buffer.from(data))).toBe(true);
    expect((await store.get(asset.id))?.path).toBe(asset.path);
    expect(await store.listByJob('j1')).toHaveLength(1);
  });

  it('dedupes identical bytes to a single file but keeps per-job rows', async () => {
    const { store, root, db } = await makeStore();
    await seedJob(db, 'j1');
    await seedJob(db, 'j2');
    const data = png(2);
    const a = await store.save({ kind: 'image', mimeType: 'image/png', data, jobId: 'j1' });
    const b = await store.save({ kind: 'image', mimeType: 'image/png', data, jobId: 'j2' });
    expect(a.path).toBe(b.path);
    expect(a.id).not.toBe(b.id);
    expect(await store.listAll()).toHaveLength(2);
    expect(countFiles(root, '.png')).toBe(1);
    expect(countFiles(root, '.thumb.webp')).toBe(1);
  });

  it('generates a bounded webp thumbnail for images', async () => {
    const { store } = await makeStore();
    const asset = await store.save({
      kind: 'image',
      mimeType: 'image/png',
      data: png(3, 512),
      width: 512,
      height: 512,
    });
    expect(store.thumbnailPath(asset)).toMatch(/\.thumb\.webp$/);
    const thumb = store.readThumbnail(asset);
    expect(thumb).not.toBeNull();
    const meta = await sharp(thumb ?? undefined).metadata();
    expect(meta.format).toBe('webp');
    expect(meta.width ?? 0).toBeLessThanOrEqual(256);
    expect(meta.height ?? 0).toBeLessThanOrEqual(256);
  });

  it('does not thumbnail non-image assets', async () => {
    const { store } = await makeStore();
    const asset = await store.save({
      kind: 'audio',
      mimeType: 'audio/wav',
      data: new Uint8Array(randomBytes(64)),
    });
    expect(store.thumbnailPath(asset)).toBeNull();
    expect(store.readThumbnail(asset)).toBeNull();
  });

  it('rejects empty data', async () => {
    const { store } = await makeStore();
    await expect(
      store.save({ kind: 'image', mimeType: 'image/png', data: new Uint8Array() }),
    ).rejects.toMatchObject({
      code: 'EMPTY_ASSET',
    });
  });

  it('enforces the size limit', async () => {
    const { store } = await makeStore(16);
    await expect(
      store.save({ kind: 'image', mimeType: 'image/png', data: png(4) }),
    ).rejects.toSatisfy(
      (error: unknown) =>
        error instanceof AppError && error.status === 413 && error.code === 'ASSET_TOO_LARGE',
    );
  });

  it('guards against path traversal on read', async () => {
    const { store } = await makeStore();
    const asset = await store.save({ kind: 'image', mimeType: 'image/png', data: png(5) });
    const malicious: Asset = { ...asset, path: '../../secret.txt' };
    expect(() => store.readBytes(malicious)).toThrow(AppError);
    expect(() => store.readThumbnail(malicious)).toThrow(AppError);
  });

  it('marks and unmarks an asset favorite', async () => {
    const { store } = await makeStore();
    const asset = await store.save({ kind: 'image', mimeType: 'image/png', data: png(6) });
    expect(asset.favorite).toBe(false);
    expect((await store.setFavorite(asset.id, true)).favorite).toBe(true);
    expect((await store.get(asset.id))?.favorite).toBe(true);
    expect((await store.setFavorite(asset.id, false)).favorite).toBe(false);
  });

  it('rejects favoriting an unknown asset', async () => {
    const { store } = await makeStore();
    await expect(store.setFavorite('missing', true)).rejects.toMatchObject({
      code: 'ASSET_NOT_FOUND',
    });
  });

  it('deletes the row and unlinks the file and thumbnail', async () => {
    const { store, root } = await makeStore();
    const asset = await store.save({ kind: 'image', mimeType: 'image/png', data: png(7) });
    expect(countFiles(root, '.png')).toBe(1);
    expect(countFiles(root, '.thumb.webp')).toBe(1);
    await store.delete(asset.id);
    expect(await store.get(asset.id)).toBeNull();
    expect(countFiles(root, '.png')).toBe(0);
    expect(countFiles(root, '.thumb.webp')).toBe(0);
  });

  it('keeps a shared file until the last row referencing it is deleted', async () => {
    const { store, root, db } = await makeStore();
    await seedJob(db, 'j1');
    await seedJob(db, 'j2');
    const data = png(8);
    const a = await store.save({ kind: 'image', mimeType: 'image/png', data, jobId: 'j1' });
    const b = await store.save({ kind: 'image', mimeType: 'image/png', data, jobId: 'j2' });
    await store.delete(a.id);
    expect(countFiles(root, '.png')).toBe(1);
    expect(countFiles(root, '.thumb.webp')).toBe(1);
    expect(await store.get(b.id)).not.toBeNull();
    await store.delete(b.id);
    expect(countFiles(root, '.png')).toBe(0);
    expect(countFiles(root, '.thumb.webp')).toBe(0);
  });

  it('rejects deleting an unknown asset', async () => {
    const { store } = await makeStore();
    await expect(store.delete('missing')).rejects.toMatchObject({ code: 'ASSET_NOT_FOUND' });
  });
});
