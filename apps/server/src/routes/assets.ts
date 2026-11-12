import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { assetListQuerySchema, assetSchema } from '@minkai/shared';
import type { AssetStore } from '../assets/store.js';
import { AppError } from '../errors.js';

const idParams = z.object({ id: z.string().min(1) });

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
    if (thumb === null) throw new AppError(404, 'THUMBNAIL_NOT_FOUND', `No thumbnail for asset: ${id}`);
    return reply.type('image/webp').send(thumb);
  });
}