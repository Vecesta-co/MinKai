import { afterEach, describe, expect, it } from 'vitest';
import { synthesizePng } from '@minkai/providers';
import {
  apiErrorSchema,
  assetSchema,
  jobSchema,
  MAX_REFERENCE_IMAGE_BYTES,
  type Asset,
} from '@minkai/shared';
import {
  authHeaders,
  fastRegistry,
  hostHeader,
  jobBody,
  waitForJob,
} from './fixtures/api-helpers.js';
import { createTestApp, type TestContext } from './helpers.js';

let ctx: TestContext | undefined;

afterEach(async () => {
  await ctx?.cleanup();
  ctx = undefined;
});

async function seedAsset(context: TestContext): Promise<Asset> {
  const created = await context.app.inject({
    method: 'POST',
    url: '/api/jobs',
    headers: authHeaders(context),
    payload: jobBody(),
  });
  const job = jobSchema.parse(created.json());
  await waitForJob(context, job.id);
  const list = await context.app.inject({
    method: 'GET',
    url: `/api/assets?jobId=${job.id}`,
    headers: hostHeader,
  });
  const assets = list.json().map((a: unknown) => assetSchema.parse(a));
  expect(assets).toHaveLength(1);
  return assets[0] as Asset;
}

describe('GET /api/assets', () => {
  it('lists assets for a completed job and gets one by id', async () => {
    ctx = await createTestApp({}, undefined, fastRegistry());
    const asset = await seedAsset(ctx);
    expect(asset.kind).toBe('image');
    expect(asset.mimeType).toBe('image/png');

    const all = await ctx.app.inject({ method: 'GET', url: '/api/assets', headers: hostHeader });
    expect(all.json().map((a: unknown) => assetSchema.parse(a))).toHaveLength(1);

    const got = await ctx.app.inject({
      method: 'GET',
      url: `/api/assets/${asset.id}`,
      headers: hostHeader,
    });
    expect(assetSchema.parse(got.json()).id).toBe(asset.id);

    const missing = await ctx.app.inject({
      method: 'GET',
      url: '/api/assets/missing',
      headers: hostHeader,
    });
    expect(missing.statusCode).toBe(404);
    expect(apiErrorSchema.parse(missing.json()).error.code).toBe('ASSET_NOT_FOUND');
  });

  it('serves the original PNG bytes with the right content-type', async () => {
    ctx = await createTestApp({}, undefined, fastRegistry());
    const asset = await seedAsset(ctx);
    const res = await ctx.app.inject({
      method: 'GET',
      url: `/api/assets/${asset.id}/file`,
      headers: hostHeader,
    });
    expect(res.statusCode).toBe(200);
    expect(res.headers['content-type']).toContain('image/png');
    const bytes = res.rawPayload;
    expect(
      bytes.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])),
    ).toBe(true);
    expect(bytes.byteLength).toBe(asset.bytes);
  });

  it('serves a bounded webp thumbnail', async () => {
    ctx = await createTestApp({}, undefined, fastRegistry());
    const asset = await seedAsset(ctx);
    const res = await ctx.app.inject({
      method: 'GET',
      url: `/api/assets/${asset.id}/thumbnail`,
      headers: hostHeader,
    });
    expect(res.statusCode).toBe(200);
    expect(res.headers['content-type']).toContain('image/webp');
    const bytes = res.rawPayload;
    expect(bytes.subarray(0, 4).toString('ascii')).toBe('RIFF');
    expect(bytes.subarray(8, 12).toString('ascii')).toBe('WEBP');
  });

  it('404s file and thumbnail for an unknown asset', async () => {
    ctx = await createTestApp({}, undefined, fastRegistry());
    const file = await ctx.app.inject({
      method: 'GET',
      url: '/api/assets/missing/file',
      headers: hostHeader,
    });
    expect(file.statusCode).toBe(404);
    const thumb = await ctx.app.inject({
      method: 'GET',
      url: '/api/assets/missing/thumbnail',
      headers: hostHeader,
    });
    expect(thumb.statusCode).toBe(404);
  });
});

function referencePayload(
  mimeType: string,
  data: Uint8Array,
): { mimeType: string; dataBase64: string } {
  return { mimeType, dataBase64: Buffer.from(data).toString('base64') };
}

describe('POST /api/assets (reference upload)', () => {
  it('stores a valid reference image with its real dimensions', async () => {
    ctx = await createTestApp({}, undefined, fastRegistry());
    const data = synthesizePng({ width: 64, height: 48, seed: 1, prompt: 'ref' });
    const res = await ctx.app.inject({
      method: 'POST',
      url: '/api/assets',
      headers: authHeaders(ctx),
      payload: referencePayload('image/png', data),
    });
    expect(res.statusCode).toBe(201);
    const asset = assetSchema.parse(res.json());
    expect(asset.kind).toBe('image');
    expect(asset.jobId).toBeNull();
    expect(asset.width).toBe(64);
    expect(asset.height).toBe(48);
    expect(asset.favorite).toBe(false);
  });

  it('rejects an unsupported mime type at the schema boundary', async () => {
    ctx = await createTestApp({}, undefined, fastRegistry());
    const res = await ctx.app.inject({
      method: 'POST',
      url: '/api/assets',
      headers: authHeaders(ctx),
      payload: { mimeType: 'image/gif', dataBase64: 'AAAA' },
    });
    expect(res.statusCode).toBe(400);
    expect(apiErrorSchema.parse(res.json()).error.code).toBe('VALIDATION_ERROR');
  });

  it('rejects a decoded reference image over the byte limit', async () => {
    ctx = await createTestApp({}, undefined, fastRegistry());
    const data = Buffer.alloc(MAX_REFERENCE_IMAGE_BYTES + 1);
    const res = await ctx.app.inject({
      method: 'POST',
      url: '/api/assets',
      headers: authHeaders(ctx),
      payload: referencePayload('image/png', data),
    });
    expect(res.statusCode).toBe(413);
    expect(apiErrorSchema.parse(res.json()).error.code).toBe('REFERENCE_TOO_LARGE');
  });

  it('rejects bytes that are not a readable image', async () => {
    ctx = await createTestApp({}, undefined, fastRegistry());
    const res = await ctx.app.inject({
      method: 'POST',
      url: '/api/assets',
      headers: authHeaders(ctx),
      payload: referencePayload('image/png', Buffer.from('not an image')),
    });
    expect(res.statusCode).toBe(400);
    expect(apiErrorSchema.parse(res.json()).error.code).toBe('INVALID_IMAGE');
  });

  it('rejects a mislabeled image whose content does not match the mime', async () => {
    ctx = await createTestApp({}, undefined, fastRegistry());
    const data = synthesizePng({ width: 32, height: 32, seed: 2, prompt: 'ref' });
    const res = await ctx.app.inject({
      method: 'POST',
      url: '/api/assets',
      headers: authHeaders(ctx),
      payload: referencePayload('image/webp', data),
    });
    expect(res.statusCode).toBe(400);
    expect(apiErrorSchema.parse(res.json()).error.code).toBe('INVALID_IMAGE');
  });

  it('requires a session token', async () => {
    ctx = await createTestApp({}, undefined, fastRegistry());
    const res = await ctx.app.inject({
      method: 'POST',
      url: '/api/assets',
      headers: hostHeader,
      payload: { mimeType: 'image/png', dataBase64: 'AAAA' },
    });
    expect(res.statusCode).toBe(401);
  });
});

describe('PATCH and DELETE /api/assets', () => {
  it('favorites then deletes an asset', async () => {
    ctx = await createTestApp({}, undefined, fastRegistry());
    const asset = await seedAsset(ctx);
    const fav = await ctx.app.inject({
      method: 'PATCH',
      url: `/api/assets/${asset.id}/favorite`,
      headers: authHeaders(ctx),
      payload: { favorite: true },
    });
    expect(fav.statusCode).toBe(200);
    expect(assetSchema.parse(fav.json()).favorite).toBe(true);

    const del = await ctx.app.inject({
      method: 'DELETE',
      url: `/api/assets/${asset.id}`,
      headers: authHeaders(ctx),
    });
    expect(del.statusCode).toBe(204);
    const gone = await ctx.app.inject({
      method: 'GET',
      url: `/api/assets/${asset.id}`,
      headers: hostHeader,
    });
    expect(gone.statusCode).toBe(404);
  });

  it('404s favoriting an unknown asset', async () => {
    ctx = await createTestApp({}, undefined, fastRegistry());
    const res = await ctx.app.inject({
      method: 'PATCH',
      url: '/api/assets/missing/favorite',
      headers: authHeaders(ctx),
      payload: { favorite: true },
    });
    expect(res.statusCode).toBe(404);
    expect(apiErrorSchema.parse(res.json()).error.code).toBe('ASSET_NOT_FOUND');
  });
});
