import type { FastifyInstance } from 'fastify';
import sharp from 'sharp';
import { z } from 'zod';
import {
  MAX_REFERENCE_IMAGE_BYTES,
  assetListQuerySchema,
  assetSchema,
  setFavoriteBodySchema,
  uploadAssetBodySchema,
} from '@minkai/shared';
import type { AssetStore } from '../assets/store.js';
import { AppError } from '../errors.js';

const idParams = z.object({ id: z.string().min(1) });

// The decoded format must match the declared mime so a mislabeled upload cannot
// store bytes under the wrong content-type.
const FORMAT_BY_MIME: Record<string, string> = {
  'image/png': 'png',
  'image/jpeg': 'jpeg',
  'image/webp': 'webp',
};

// base64 inflates the 10 MB image cap by ~4/3; leave headroom for the envelope.
const REFERENCE_BODY_LIMIT = 16 * 1024 * 1024;

export function registerAssetRoutes(app: FastifyInstance, assets: AssetStore): void {
  app.get('/api/assets', async (request) => {
    const query = assetListQuerySchema.parse(request.query);
    const rows = query.jobId ? await assets.listByJob(query.jobId) : await assets.listAll();
    return rows.map((asset) => assetSchema.parse(asset));
  });

  app.get('/api/assets/:id', async (request) => {
    const { id } = idParams.parse(request.params);
    const asset = await assets.get(id);
    if (!asset) throw new AppError(404, 'ASSET_NOT_FOUND', `Unknown asset: ${id}`);
    return assetSchema.parse(asset);
  });

  app.get('/api/assets/:id/file', async (request, reply) => {
    const { id } = idParams.parse(request.params);
    const asset = await assets.get(id);
    if (!asset) throw new AppError(404, 'ASSET_NOT_FOUND', `Unknown asset: ${id}`);
    // readBytes resolves through the store's path-traversal guard.
    return reply.type(asset.mimeType).send(assets.readBytes(asset));
  });

  app.get('/api/assets/:id/thumbnail', async (request, reply) => {
    const { id } = idParams.parse(request.params);
    const asset = await assets.get(id);
    if (!asset) throw new AppError(404, 'ASSET_NOT_FOUND', `Unknown asset: ${id}`);
    const thumb = assets.readThumbnail(asset);
    if (thumb === null)
      throw new AppError(404, 'THUMBNAIL_NOT_FOUND', `No thumbnail for asset: ${id}`);
    return reply.type('image/webp').send(thumb);
  });

  app.post('/api/assets', { bodyLimit: REFERENCE_BODY_LIMIT }, async (request, reply) => {
    const body = uploadAssetBodySchema.parse(request.body);
    const data = Buffer.from(body.dataBase64, 'base64');
    if (data.byteLength === 0) throw new AppError(400, 'EMPTY_ASSET', 'Reference image is empty.');
    if (data.byteLength > MAX_REFERENCE_IMAGE_BYTES) {
      throw new AppError(
        413,
        'REFERENCE_TOO_LARGE',
        `Reference image exceeds the ${MAX_REFERENCE_IMAGE_BYTES} byte limit.`,
      );
    }
    const meta = await sharp(data)
      .metadata()
      .catch(() => null);
    if (meta === null || meta.format !== FORMAT_BY_MIME[body.mimeType]) {
      throw new AppError(
        400,
        'INVALID_IMAGE',
        'The reference file is not a readable image of the declared type.',
      );
    }
    const asset = await assets.save({
      kind: 'image',
      mimeType: body.mimeType,
      data,
      width: meta.width ?? null,
      height: meta.height ?? null,
    });
    return reply.status(201).send(assetSchema.parse(asset));
  });

  app.patch('/api/assets/:id/favorite', async (request) => {
    const { id } = idParams.parse(request.params);
    const { favorite } = setFavoriteBodySchema.parse(request.body);
    return assetSchema.parse(await assets.setFavorite(id, favorite));
  });

  app.delete('/api/assets/:id', async (request, reply) => {
    const { id } = idParams.parse(request.params);
    await assets.delete(id);
    return reply.status(204).send();
  });
}
