import { afterEach, describe, expect, it } from 'vitest';
import { CATALOG } from '@minkai/catalog';
import { FakeComfyServer } from '@minkai/fake-comfyui';
import {
  apiErrorSchema,
  assetSchema,
  comfyStatusSchema,
  jobSchema,
  preflightResultSchema,
} from '@minkai/shared';
import { createTestApp, type TestContext } from './helpers.js';

let ctx: TestContext | undefined;
let fake: FakeComfyServer | null = null;
const host = { host: '127.0.0.1:8787' };

afterEach(async () => {
  await ctx?.cleanup();
  ctx = undefined;
  await fake?.stop();
  fake = null;
});

function auth(): Record<string, string> {
  return { ...host, 'x-session-token': ctx?.sessionToken ?? '' };
}

async function startFake(
  options: ConstructorParameters<typeof FakeComfyServer>[0] = {},
): Promise<FakeComfyServer> {
  fake = new FakeComfyServer({ stepDelayMs: 1, ...options });
  await fake.start();
  return fake;
}

async function connect(app: TestContext, baseUrl: string): Promise<void> {
  const res = await app.app.inject({
    method: 'PUT',
    url: '/api/providers/comfyui/settings',
    headers: { ...host, 'x-session-token': app.sessionToken },
    payload: { baseUrl },
  });
  expect(res.statusCode).toBe(200);
}

const sleep = (ms: number): Promise<void> => new Promise((resolve) => setTimeout(resolve, ms));

describe('GET /api/comfyui/status', () => {
  it('reports a reachable ComfyUI with version, nodes and template readiness', async () => {
    const server = await startFake();
    ctx = await createTestApp();
    await connect(ctx, server.baseUrl);
    const res = await ctx.app.inject({ method: 'GET', url: '/api/comfyui/status', headers: host });
    expect(res.statusCode).toBe(200);
    const status = comfyStatusSchema.parse(res.json());
    expect(status.reachable).toBe(true);
    expect(status.version).not.toBeNull();
    expect(status.nodeCount).toBeGreaterThan(0);
    expect(status.installGuide).toBeNull();
    expect(status.templates).toHaveLength(5);
    expect(status.templates.find((t) => t.id === 'comfyui-sd15-t2i')?.ready).toBe(true);
    expect(status.templates.find((t) => t.id === 'anima-snapref-local')?.ready).toBe(true);
  });

  it('returns an install guide when ComfyUI is unreachable', async () => {
    const server = await startFake();
    const deadUrl = server.baseUrl;
    await server.stop();
    fake = null;
    ctx = await createTestApp();
    await connect(ctx, deadUrl);
    const res = await ctx.app.inject({ method: 'GET', url: '/api/comfyui/status', headers: host });
    expect(res.statusCode).toBe(200);
    const status = comfyStatusSchema.parse(res.json());
    expect(status.reachable).toBe(false);
    expect(status.installGuide).toContain('Install ComfyUI');
    expect(status.error).not.toBeNull();
    expect(status.templates).toEqual([]);
  });
});

describe('POST /api/comfyui/preflight', () => {
  it('passes for a template whose nodes and models are present', async () => {
    const server = await startFake();
    ctx = await createTestApp();
    await connect(ctx, server.baseUrl);
    const res = await ctx.app.inject({
      method: 'POST',
      url: '/api/comfyui/preflight',
      headers: auth(),
      payload: { modelId: 'comfyui-sd15-t2i' },
    });
    expect(res.statusCode).toBe(200);
    const result = preflightResultSchema.parse(res.json());
    expect(result.ok).toBe(true);
    expect(result.missingModels).toEqual([]);
    expect(result.missingNodes).toEqual([]);
  });

  it('names a missing model file and where to put it', async () => {
    const server = await startFake({ models: {} });
    ctx = await createTestApp();
    await connect(ctx, server.baseUrl);
    const res = await ctx.app.inject({
      method: 'POST',
      url: '/api/comfyui/preflight',
      headers: auth(),
      payload: { modelId: 'comfyui-sd15-t2i' },
    });
    const result = preflightResultSchema.parse(res.json());
    expect(result.ok).toBe(false);
    expect(result.missingModels.length).toBeGreaterThan(0);
    expect(result.message).toContain('place it in');
    expect(result.message).toContain('MinKai never downloads');
  });

  it('names a missing node class', async () => {
    const server = await startFake({ missingNodes: ['KSampler'] });
    ctx = await createTestApp();
    await connect(ctx, server.baseUrl);
    const res = await ctx.app.inject({
      method: 'POST',
      url: '/api/comfyui/preflight',
      headers: auth(),
      payload: { modelId: 'comfyui-sd15-t2i' },
    });
    const result = preflightResultSchema.parse(res.json());
    expect(result.ok).toBe(false);
    expect(result.missingNodes).toContain('KSampler');
    expect(result.message).toContain('update ComfyUI');
  });

  it('passes for the Anima + SnapRef template with its custom node and files installed', async () => {
    const server = await startFake();
    ctx = await createTestApp();
    await connect(ctx, server.baseUrl);
    const res = await ctx.app.inject({
      method: 'POST',
      url: '/api/comfyui/preflight',
      headers: auth(),
      payload: { modelId: 'anima-snapref-local' },
    });
    expect(res.statusCode).toBe(200);
    const result = preflightResultSchema.parse(res.json());
    expect(result.ok).toBe(true);
    expect(result.resolved.map((model) => model.value)).toEqual(
      expect.arrayContaining([
        'anima-base-v1.0.safetensors',
        'qwen_3_06b_base.safetensors',
        'qwen_image_vae.safetensors',
        'snapref_v3.safetensors',
      ]),
    );
  });

  it('explains how to install the missing SnapRef custom node', async () => {
    const server = await startFake({ missingNodes: ['SnapRefSimple'] });
    ctx = await createTestApp();
    await connect(ctx, server.baseUrl);
    const res = await ctx.app.inject({
      method: 'POST',
      url: '/api/comfyui/preflight',
      headers: auth(),
      payload: { modelId: 'anima-snapref-local' },
    });
    const result = preflightResultSchema.parse(res.json());
    expect(result.ok).toBe(false);
    expect(result.missingNodes).toContain('SnapRefSimple');
    expect(result.message).toContain('ComfyUI/custom_nodes/snapref');
  });

  it('is a 503 when ComfyUI is unreachable, not a hang', async () => {
    const server = await startFake();
    const deadUrl = server.baseUrl;
    await server.stop();
    fake = null;
    ctx = await createTestApp();
    await connect(ctx, deadUrl);
    const res = await ctx.app.inject({
      method: 'POST',
      url: '/api/comfyui/preflight',
      headers: auth(),
      payload: { modelId: 'comfyui-sd15-t2i' },
    });
    expect(res.statusCode).toBe(503);
    expect(apiErrorSchema.parse(res.json()).error.code).toBe('provider-down');
  });
});

describe('ComfyUI generation through the job engine', () => {
  it('runs a stored-settings job end to end and saves an image asset', async () => {
    const server = await startFake();
    ctx = await createTestApp();
    await connect(ctx, server.baseUrl);
    const defaults = CATALOG.find((model) => model.id === 'comfyui-sd15-t2i')?.defaults ?? {};
    const created = await ctx.app.inject({
      method: 'POST',
      url: '/api/jobs',
      headers: auth(),
      payload: {
        providerId: 'comfyui',
        modelId: 'comfyui-sd15-t2i',
        capability: 'text-to-image',
        prompt: 'a red panda',
        params: defaults,
      },
    });
    expect(created.statusCode).toBe(201);
    const job = jobSchema.parse(created.json());

    let status = job.status;
    const deadline = Date.now() + 15000;
    while (status === 'queued' || status === 'running') {
      if (Date.now() > deadline) throw new Error('job did not finish in time');
      await sleep(50);
      const polled = await ctx.app.inject({
        method: 'GET',
        url: `/api/jobs/${job.id}`,
        headers: host,
      });
      status = jobSchema.parse(polled.json()).status;
    }
    expect(status).toBe('succeeded');

    const assets = await ctx.app.inject({
      method: 'GET',
      url: `/api/assets?jobId=${job.id}`,
      headers: host,
    });
    const list = (assets.json() as unknown[]).map((a) => assetSchema.parse(a));
    expect(list).toHaveLength(1);
    expect(list[0]).toMatchObject({ kind: 'image', mimeType: 'image/png' });
  });
});
