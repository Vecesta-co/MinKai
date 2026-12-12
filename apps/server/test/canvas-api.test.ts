import { afterEach, describe, expect, it } from 'vitest';
import { apiErrorSchema } from '@minkai/shared';
import { authHeaders, fastRegistry, hostHeader } from './fixtures/api-helpers.js';
import { createTestApp, type TestContext } from './helpers.js';

let ctx: TestContext | undefined;

afterEach(async () => {
  await ctx?.cleanup();
  ctx = undefined;
});

interface RunResultJson {
  runId: string;
  status: string;
  statuses: Record<string, string>;
  values: Record<string, { assetIds?: string[] }>;
}

const chainGraph = {
  version: 2,
  nodes: [
    { id: 'p', type: 'prompt', position: { x: 0, y: 0 }, data: { text: 'a quiet harbor' } },
    {
      id: 'm',
      type: 'model',
      position: { x: 0, y: 0 },
      data: { modelId: 'sd-1.5', params: { width: 64, height: 64, steps: 4, guidance: 7 } },
    },
    { id: 'o', type: 'output', position: { x: 0, y: 0 }, data: {} },
  ],
  edges: [
    { id: 'e1', source: 'p', sourcePort: 'text', target: 'm', targetPort: 'prompt' },
    { id: 'e2', source: 'm', sourcePort: 'result', target: 'o', targetPort: 'image' },
  ],
};

async function waitForRun(runId: string, deadlineMs = 6000): Promise<RunResultJson> {
  const start = Date.now();
  for (;;) {
    const res = await ctx?.app.inject({
      method: 'GET',
      url: `/api/canvas/runs/${runId}`,
      headers: hostHeader,
    });
    if (res?.statusCode === 200) return res.json() as RunResultJson;
    if (Date.now() - start > deadlineMs) throw new Error(`run ${runId} never finished`);
    await new Promise((resolve) => setTimeout(resolve, 25));
  }
}

describe('POST /api/canvas/run', () => {
  it('accepts a graph, runs it over the engine and stores the result', async () => {
    ctx = await createTestApp({}, undefined, fastRegistry());
    const res = await ctx.app.inject({
      method: 'POST',
      url: '/api/canvas/run',
      headers: authHeaders(ctx),
      payload: { graph: chainGraph },
    });
    expect(res.statusCode).toBe(202);
    const { runId } = res.json() as { runId: string };
    const result = await waitForRun(runId);
    expect(result.status).toBe('succeeded');
    expect(result.statuses.o).toBe('succeeded');
    expect(result.values.o?.assetIds).toHaveLength(1);
  });

  it('rejects a cyclic graph with GRAPH_CYCLE', async () => {
    ctx = await createTestApp({}, undefined, fastRegistry());
    const cyclic = {
      version: 2,
      nodes: [
        { id: 'm1', type: 'model', position: { x: 0, y: 0 }, data: {} },
        { id: 'm2', type: 'model', position: { x: 0, y: 0 }, data: {} },
      ],
      edges: [
        { id: 'e1', source: 'm1', sourcePort: 'result', target: 'm2', targetPort: 'image' },
        { id: 'e2', source: 'm2', sourcePort: 'result', target: 'm1', targetPort: 'image' },
      ],
    };
    const res = await ctx.app.inject({
      method: 'POST',
      url: '/api/canvas/run',
      headers: authHeaders(ctx),
      payload: { graph: cyclic },
    });
    expect(res.statusCode).toBe(400);
    expect(apiErrorSchema.parse(res.json()).error.code).toBe('GRAPH_CYCLE');
  });

  it('rejects an unknown graph version and a malformed graph', async () => {
    ctx = await createTestApp({}, undefined, fastRegistry());
    const version = await ctx.app.inject({
      method: 'POST',
      url: '/api/canvas/run',
      headers: authHeaders(ctx),
      payload: { graph: { version: 99, nodes: [], edges: [] } },
    });
    expect(version.statusCode).toBe(400);
    expect(apiErrorSchema.parse(version.json()).error.code).toBe('GRAPH_VERSION');
    const malformed = await ctx.app.inject({
      method: 'POST',
      url: '/api/canvas/run',
      headers: authHeaders(ctx),
      payload: { graph: { version: 2, nodes: 'nope' } },
    });
    expect(malformed.statusCode).toBe(400);
  });

  it('requires a session token', async () => {
    ctx = await createTestApp({}, undefined, fastRegistry());
    const res = await ctx.app.inject({
      method: 'POST',
      url: '/api/canvas/run',
      headers: hostHeader,
      payload: { graph: chainGraph },
    });
    expect(res.statusCode).toBe(401);
  });
});

describe('POST /api/canvas/cancel', () => {
  it('cancels a running graph', async () => {
    ctx = await createTestApp({}, undefined, fastRegistry(5000));
    const res = await ctx.app.inject({
      method: 'POST',
      url: '/api/canvas/run',
      headers: authHeaders(ctx),
      payload: { graph: chainGraph },
    });
    const { runId } = res.json() as { runId: string };
    const cancel = await ctx.app.inject({
      method: 'POST',
      url: '/api/canvas/cancel',
      headers: authHeaders(ctx),
      payload: { runId },
    });
    expect(cancel.statusCode).toBe(200);
    const result = await waitForRun(runId);
    expect(result.status).toBe('canceled');
  });

  it('404s on an unknown run', async () => {
    ctx = await createTestApp({}, undefined, fastRegistry());
    const res = await ctx.app.inject({
      method: 'POST',
      url: '/api/canvas/cancel',
      headers: authHeaders(ctx),
      payload: { runId: 'ghost' },
    });
    expect(res.statusCode).toBe(404);
    expect(apiErrorSchema.parse(res.json()).error.code).toBe('RUN_NOT_FOUND');
  });
});

describe('GET /api/canvas/runs/:id', () => {
  it('404s on an unknown run', async () => {
    ctx = await createTestApp({}, undefined, fastRegistry());
    const res = await ctx.app.inject({
      method: 'GET',
      url: '/api/canvas/runs/ghost',
      headers: hostHeader,
    });
    expect(res.statusCode).toBe(404);
  });
});
