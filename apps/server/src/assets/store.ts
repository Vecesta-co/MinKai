import { createHash, randomUUID } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, unlinkSync, writeFileSync } from 'node:fs';
import { dirname, resolve, sep } from 'node:path';
import { eq } from 'drizzle-orm';
import type { Asset, AssetKind } from '@minkai/shared';
import type { Db } from '../db/index.js';
import { assets } from '../db/schema.js';
import { AppError } from '../errors.js';
import { makeThumbnail } from './thumbnail.js';

export const MAX_ASSET_BYTES = 50 * 1024 * 1024;
export const ASSETS_DIR = 'assets';

const EXTENSIONS: Record<string, string> = {
  'image/png': 'png',
  'image/jpeg': 'jpg',
  'image/webp': 'webp',
  'video/mp4': 'mp4',
  'video/webm': 'webm',
  'audio/wav': 'wav',
  'audio/mpeg': 'mp3',
};

export interface SaveAssetInput {
  projectId?: string | null;
  jobId?: string | null;
  kind: AssetKind;
  mimeType: string;
  data: Uint8Array;
  width?: number | null;
  height?: number | null;
  durationMs?: number | null;
}

function toAsset(row: typeof assets.$inferSelect): Asset {
  return {
    id: row.id,
    projectId: row.projectId,
    jobId: row.jobId,
    kind: row.kind as AssetKind,
    mimeType: row.mimeType,
    path: row.path,
    bytes: row.bytes,
    width: row.width,
    height: row.height,
    durationMs: row.durationMs,
    favorite: row.favorite,
    createdAt: row.createdAt,
  };
}

type AssetWriter = Pick<Db, 'insert'>;

// Content-addressed disk store: identical bytes share one file (and one
// thumbnail); each save still gets its own row so job linkage is preserved.
export class AssetStore {
  constructor(
    private readonly dataDir: string,
    private readonly db: Db,
    private readonly maxBytes: number = MAX_ASSET_BYTES,
  ) {}

  async save(input: SaveAssetInput): Promise<Asset> {
    const asset = await this.prepare(input);
    await this.insert(asset);
    return asset;
  }

  async prepare(input: SaveAssetInput): Promise<Asset> {
    if (input.data.byteLength === 0) {
      throw new AppError(400, 'EMPTY_ASSET', 'Asset data is empty.');
    }
    if (input.data.byteLength > this.maxBytes) {
      throw new AppError(413, 'ASSET_TOO_LARGE', `Asset exceeds the ${this.maxBytes} byte limit.`);
    }
    const hash = createHash('sha256').update(input.data).digest('hex');
    const ext = EXTENSIONS[input.mimeType] ?? 'bin';
    const relative = `${ASSETS_DIR}/${hash.slice(0, 2)}/${hash}.${ext}`;
    const target = this.resolveSafe(relative);
    mkdirSync(dirname(target), { recursive: true });
    if (!existsSync(target)) writeFileSync(target, input.data);

    if (input.kind === 'image') {
      const thumbRelative = `${ASSETS_DIR}/${hash.slice(0, 2)}/${hash}.thumb.webp`;
      const thumbTarget = this.resolveSafe(thumbRelative);
      if (!existsSync(thumbTarget)) writeFileSync(thumbTarget, await makeThumbnail(input.data));
    }

    const id = randomUUID();
    const projectId = input.projectId ?? null;
    const jobId = input.jobId ?? null;
    const bytes = input.data.byteLength;
    const width = input.width ?? null;
    const height = input.height ?? null;
    const durationMs = input.durationMs ?? null;
    const createdAt = new Date().toISOString();
    return {
      id,
      projectId,
      jobId,
      kind: input.kind,
      mimeType: input.mimeType,
      path: relative,
      bytes,
      width,
      height,
      durationMs,
      favorite: false,
      createdAt,
    };
  }

  async insert(asset: Asset, writer: AssetWriter = this.db): Promise<void> {
    await writer.insert(assets).values(asset);
  }

  async get(id: string): Promise<Asset | null> {
    const rows = await this.db.select().from(assets).where(eq(assets.id, id)).limit(1);
    const row = rows[0];
    return row ? toAsset(row) : null;
  }

  async listByJob(jobId: string): Promise<Asset[]> {
    const rows = await this.db.select().from(assets).where(eq(assets.jobId, jobId));
    return rows.map(toAsset);
  }

  async listAll(): Promise<Asset[]> {
    const rows = await this.db.select().from(assets);
    return rows.map(toAsset);
  }

  async setFavorite(id: string, favorite: boolean): Promise<Asset> {
    const existing = await this.get(id);
    if (!existing) throw new AppError(404, 'ASSET_NOT_FOUND', `Unknown asset: ${id}`);
    await this.db.update(assets).set({ favorite }).where(eq(assets.id, id));
    return { ...existing, favorite };
  }

  async delete(id: string): Promise<void> {
    const existing = await this.get(id);
    if (!existing) throw new AppError(404, 'ASSET_NOT_FOUND', `Unknown asset: ${id}`);
    await this.db.delete(assets).where(eq(assets.id, id));
    // Content-addressed files are shared across rows; unlink only once the last
    // row referencing this path is gone, so dedup never strands a live asset.
    const stillReferenced = await this.db
      .select({ id: assets.id })
      .from(assets)
      .where(eq(assets.path, existing.path))
      .limit(1);
    if (stillReferenced.length > 0) return;
    this.unlinkIfPresent(this.resolveSafe(existing.path));
    const thumb = this.thumbnailPath(existing);
    if (thumb !== null) this.unlinkIfPresent(this.resolveSafe(thumb));
  }

  readBytes(asset: Asset): Buffer {
    return readFileSync(this.resolveSafe(asset.path));
  }

  thumbnailPath(asset: Asset): string | null {
    if (asset.kind !== 'image') return null;
    return asset.path.replace(/\.[^.]+$/, '.thumb.webp');
  }

  readThumbnail(asset: Asset): Buffer | null {
    const relative = this.thumbnailPath(asset);
    if (relative === null) return null;
    const target = this.resolveSafe(relative);
    return existsSync(target) ? readFileSync(target) : null;
  }

  private unlinkIfPresent(target: string): void {
    if (existsSync(target)) unlinkSync(target);
  }

  // Every path is derived from input or the DB; guard against traversal even
  // though content-hash names are inherently safe.
  private resolveSafe(relative: string): string {
    const root = resolve(this.dataDir, ASSETS_DIR);
    const target = resolve(this.dataDir, relative);
    if (target !== root && !target.startsWith(root + sep)) {
      throw new AppError(400, 'INVALID_PATH', 'Asset path escapes the asset store.');
    }
    return target;
  }
}
