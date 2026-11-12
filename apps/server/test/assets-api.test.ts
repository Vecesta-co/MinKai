import { afterEach, describe, expect, it } from 'vitest';
import { apiErrorSchema, assetSchema, jobSchema, type Asset } from '@minkai/shared';
import { authHeaders, fastRegistry, hostHeader, jobBody, waitForJob } from './fixtures/api-helpers.js';
import { createTestApp, type TestContext } from './helpers.js';

let ctx: TestContext | undefined;

afterEach(async () => {
  await ctx?.cleanup();
  ctx = undefined;
});

async function seedAsset(context: TestContext): Promise<Asset> {
  const created = await context.app.inject({
    method: 'POST', url: '/api/jobs', headers: authHeaders(context), payload: jobBody(),
  });
  const job = jobSchema.parse(created.json());
  await waitForJob(context, job.id);
  const list = await context.app.inject({ method: 'GET', url: `/api/assets?jobId=${job.id}`, headers: hostHeader });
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

    const got = await ctx.app.inject({ method: 'GET', url: `/api/assets/${asset.id}`, headers: hostHeader });
    expect(assetSchema.parse(got.json()).id).toBe(asset.id);

    const missing = await ctx.app.inject({ method: 'GET', url: '/api/assets/missing', headers: hostHeader });
    expect(missing.statusCode).toBe(404);
    expect(apiErrorSchema.parse(missing.json()).error.code).toBe('ASSET_NOT_FOUND');
  });

  it('serves the original PNG bytes with the right content-type', async () => {
    ctx = await createTestApp({}, undefined, fastRegistry());
    const asset = await seedAsset(ctx);
    const res = await ctx.app.inject({ method: 'GET', url: `/api/assets/${asset.id}/file`, headers: hostHeader });
    expect(res.statusCode).toBe(200);
    expect(res.headers['content-type']).toContain('image/png');
    const bytes = res.rawPayload;
    expect(bytes.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))).toBe(true);
    expect(bytes.byteLength).toBe(asset.bytes);
  });

  it('serves a bounded webp thumbnail', async () => {
    ctx = await createTestApp({}, undefined, fastRegistry());
    const asset = await seedAsset(ctx);
    const res = await ctx.app.inject({ method: 'GET', url: `/api/assets/${asset.id}/thumbnail`, headers: hostHeader });
    expect(res.statusCode).toBe(200);
    expect(res.headers['content-type']).toContain('image/webp');
    const bytes = res.rawPayload;
    expect(bytes.subarray(0, 4).toString('ascii')).toBe('RIFF');
    expect(bytes.subarray(8, 12).toString('ascii')).toBe('WEBP');
  });

  it('404s file and thumbnail for an unknown asset', async () => {
    ctx = await createTestApp({}, undefined, fastRegistry());
    const file = await ctx.app.inject({ method: 'GET', url: '/api/assets/missing/file', headers: hostHeader });
    expect(file.statusCode).toBe(404);
    const thumb = await ctx.app.inject({ method: 'GET', url: '/api/assets/missing/thumbnail', headers: hostHeader });
    expect(thumb.statusCode).toBe(404);
  });
});