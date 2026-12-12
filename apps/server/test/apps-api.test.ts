import { afterEach, describe, expect, it } from 'vitest';
import {
  apiErrorSchema,
  appSummarySchema,
  MAX_JSON_BYTES,
  type AppDefinition,
} from '@minkai/shared';
import { BUILTIN_APPS } from '../src/apps/builtins.js';
import { authHeaders, fastRegistry, hostHeader } from './fixtures/api-helpers.js';
import { createTestApp, type TestContext } from './helpers.js';

let ctx: TestContext | undefined;

afterEach(async () => {
  await ctx?.cleanup();
  ctx = undefined;
});

function appFile(): AppDefinition {
  return {
    version: 1,
    id: 'lantern-study',
    name: 'Lantern Study',
    description: 'A quiet cinematic lantern scene.',
    category: 'image',
    tags: ['cinematic', 'demo'],
    graph: {
      version: 2,
      nodes: [
        {
          id: 'prompt',
          type: 'prompt',
          position: { x: 0, y: 0 },
          data: { text: 'A paper lantern at dusk' },
        },
        {
          id: 'model',
          type: 'model',
          position: { x: 260, y: 0 },
          data: { modelId: 'sd-1.5', params: { width: 64, height: 64, steps: 4 }, seed: 42 },
        },
        { id: 'output', type: 'output', position: { x: 520, y: 0 }, data: {} },
      ],
      edges: [
        { id: 'e1', source: 'prompt', sourcePort: 'text', target: 'model', targetPort: 'prompt' },
        { id: 'e2', source: 'model', sourcePort: 'result', target: 'output', targetPort: 'image' },
      ],
    },
    fields: [
      {
        id: 'prompt',
        nodeId: 'prompt',
        path: 'text',
        type: 'textarea',
        label: 'Scene',
        defaultValue: 'A paper lantern at dusk',
        required: true,
        help: 'Describe the subject and setting.',
        maxLength: 8000,
      },
      {
        id: 'steps',
        nodeId: 'model',
        path: 'params.steps',
        type: 'number',
        label: 'Steps',
        defaultValue: 4,
        required: true,
        help: 'More steps take longer.',
        min: 1,
        max: 50,
        step: 1,
      },
    ],
  };
}

function errorCode(response: { json(): unknown }): string {
  return apiErrorSchema.parse(response.json()).error.code;
}

interface RunStatusJson {
  status: 'running' | 'finished';
  result: {
    status: string;
    values: Record<string, { assetIds?: string[] }>;
  } | null;
}

async function waitForAppRun(
  appId: string,
  runId: string,
  deadlineMs = 6000,
): Promise<RunStatusJson> {
  const start = Date.now();
  for (;;) {
    const response = await ctx?.app.inject({
      method: 'GET',
      url: `/api/apps/${appId}/runs/${runId}`,
      headers: hostHeader,
    });
    if (response?.statusCode === 200) {
      const status = response.json() as RunStatusJson;
      if (status.status === 'finished') return status;
    }
    if (Date.now() - start > deadlineMs) throw new Error(`App run ${runId} did not finish.`);
    await new Promise((resolve) => setTimeout(resolve, 20));
  }
}

describe('App library API', () => {
  it('publishes, lists, searches, gets, rejects duplicates and deletes an App', async () => {
    ctx = await createTestApp({}, undefined, fastRegistry());
    const headers = authHeaders(ctx);
    const created = await ctx.app.inject({
      method: 'POST',
      url: '/api/apps',
      headers,
      payload: appFile(),
    });
    expect(created.statusCode).toBe(201);
    expect(created.json()).toMatchObject({
      definition: { id: 'lantern-study' },
      source: 'published',
    });

    const listed = await ctx.app.inject({
      method: 'GET',
      url: '/api/apps?q=lantern&tag=demo&category=image',
      headers,
    });
    expect(listed.statusCode).toBe(200);
    expect(listed.json()).toMatchObject([
      { id: 'lantern-study', name: 'Lantern Study', fieldCount: 2, nodeCount: 3 },
    ]);

    const filtered = await ctx.app.inject({
      method: 'GET',
      url: '/api/apps?q=lantern&category=video',
      headers,
    });
    expect(filtered.json()).toEqual([]);

    const duplicate = await ctx.app.inject({
      method: 'POST',
      url: '/api/apps',
      headers,
      payload: appFile(),
    });
    expect(duplicate.statusCode).toBe(409);
    expect(errorCode(duplicate)).toBe('APP_EXISTS');

    const removed = await ctx.app.inject({
      method: 'DELETE',
      url: '/api/apps/lantern-study',
      headers,
    });
    expect(removed.statusCode).toBe(204);
    const missing = await ctx.app.inject({
      method: 'GET',
      url: '/api/apps/lantern-study',
      headers,
    });
    expect(missing.statusCode).toBe(404);
    expect(errorCode(missing)).toBe('APP_NOT_FOUND');
  });

  it('previews an import without saving it, then imports the identical definition', async () => {
    ctx = await createTestApp({}, undefined, fastRegistry());
    const headers = authHeaders(ctx);
    const content = JSON.stringify(appFile());
    const before = await ctx.app.inject({ method: 'GET', url: '/api/apps', headers });
    expect(before.json()).toHaveLength(BUILTIN_APPS.length);
    expect((before.json() as Array<{ id: string }>).some((app) => app.id === 'lantern-study')).toBe(
      false,
    );

    const preview = await ctx.app.inject({
      method: 'POST',
      url: '/api/apps/import/preview',
      headers,
      payload: { content },
    });
    expect(preview.statusCode).toBe(200);
    expect(preview.json()).toMatchObject({
      definition: { id: 'lantern-study', graph: { version: 2 } },
      form: [
        { id: 'prompt', label: 'Scene' },
        { id: 'steps', min: 1, max: 50 },
      ],
      plan: {
        nodeCount: 3,
        edgeCount: 2,
        generations: [{ nodeId: 'model', providerId: 'mock-local' }],
      },
    });
    const stillBefore = await ctx.app.inject({ method: 'GET', url: '/api/apps', headers });
    expect(stillBefore.json()).toHaveLength(BUILTIN_APPS.length);

    const imported = await ctx.app.inject({
      method: 'POST',
      url: '/api/apps/import',
      headers,
      payload: { content },
    });
    expect(imported.statusCode).toBe(201);
    expect(imported.json()).toMatchObject({
      definition: preview.json().definition,
      source: 'imported',
    });
  });

  it('rejects malformed, oversized, malicious and invalid App files without persisting them', async () => {
    ctx = await createTestApp({}, undefined, fastRegistry());
    const headers = authHeaders(ctx);
    const malicious = { ...appFile(), name: '<script>alert(1)</script>' };
    const badDefault = appFile();
    badDefault.fields[1]!.defaultValue = 0;
    const unknownModel = appFile();
    unknownModel.graph.nodes[1]!.data.modelId = 'missing-model';

    const cases = [
      { content: '{', code: 'INVALID_APP_FILE' },
      { content: 'é'.repeat(MAX_JSON_BYTES / 2 + 1), code: 'APP_TOO_LARGE' },
      { content: JSON.stringify(malicious), code: 'INVALID_APP_FILE' },
      { content: JSON.stringify(badDefault), code: 'INVALID_APP' },
      { content: JSON.stringify(unknownModel), code: 'UNKNOWN_MODEL' },
    ];
    for (const testCase of cases) {
      const response = await ctx.app.inject({
        method: 'POST',
        url: '/api/apps/import',
        headers,
        payload: { content: testCase.content },
      });
      expect(response.statusCode).toBe(400);
      expect(errorCode(response)).toBe(testCase.code);
    }
    const listed = await ctx.app.inject({ method: 'GET', url: '/api/apps', headers });
    expect(listed.json()).toHaveLength(BUILTIN_APPS.length);
  });

  it('requires authentication for App mutations', async () => {
    ctx = await createTestApp({}, undefined, fastRegistry());
    const response = await ctx.app.inject({
      method: 'POST',
      url: '/api/apps',
      headers: hostHeader,
      payload: appFile(),
    });
    expect(response.statusCode).toBe(401);
  });
});

describe('Built-in Apps', () => {
  it('seeds seven original Apps with two or three exposed fields', async () => {
    ctx = await createTestApp({}, undefined, fastRegistry());
    const response = await ctx.app.inject({ method: 'GET', url: '/api/apps', headers: hostHeader });
    expect(response.statusCode).toBe(200);
    const builtins = appSummarySchema
      .array()
      .parse(response.json())
      .filter((app) => app.source === 'builtin');
    expect(builtins).toHaveLength(7);
    expect(builtins.map((app) => app.id)).toEqual(
      expect.arrayContaining(BUILTIN_APPS.map((app) => app.id)),
    );
    for (const definition of BUILTIN_APPS) {
      expect(definition.fields.length).toBeGreaterThanOrEqual(2);
      expect(definition.fields.length).toBeLessThanOrEqual(3);
      expect(builtins.find((app) => app.id === definition.id)?.fieldCount).toBe(
        definition.fields.length,
      );
    }
  });

  it.each(BUILTIN_APPS)(
    '$name runs in Demo mode with its default form values',
    async (definition) => {
      ctx = await createTestApp({}, undefined, fastRegistry());
      const headers = authHeaders(ctx);
      const accepted = await ctx.app.inject({
        method: 'POST',
        url: `/api/apps/${definition.id}/run`,
        headers,
        payload: { values: {} },
      });
      expect(accepted.statusCode).toBe(202);
      const { runId } = accepted.json() as { runId: string };
      const status = await waitForAppRun(definition.id, runId);
      expect(status.result?.status).toBe('succeeded');
      expect(status.result?.values.output?.assetIds).toHaveLength(1);
    },
  );
});

describe('App form runner', () => {
  it('applies form values and runs the graph through the job engine', async () => {
    ctx = await createTestApp({}, undefined, fastRegistry());
    const headers = authHeaders(ctx);
    await ctx.app.inject({ method: 'POST', url: '/api/apps', headers, payload: appFile() });
    const invalid = await ctx.app.inject({
      method: 'POST',
      url: '/api/apps/lantern-study/run',
      headers,
      payload: { values: { steps: 99 } },
    });
    expect(invalid.statusCode).toBe(400);
    expect(errorCode(invalid)).toBe('INVALID_APP_VALUES');

    const accepted = await ctx.app.inject({
      method: 'POST',
      url: '/api/apps/lantern-study/run',
      headers,
      payload: { values: { prompt: 'A brass lantern in the rain', steps: 8 } },
    });
    expect(accepted.statusCode).toBe(202);
    const { runId } = accepted.json() as { runId: string };
    const status = await waitForAppRun('lantern-study', runId);
    expect(status.result?.status).toBe('succeeded');
    expect(status.result?.values.output?.assetIds).toHaveLength(1);
  });

  it('cancels an active App run and reports an unknown run clearly', async () => {
    ctx = await createTestApp({}, undefined, fastRegistry(5000));
    const headers = authHeaders(ctx);
    await ctx.app.inject({ method: 'POST', url: '/api/apps', headers, payload: appFile() });
    const accepted = await ctx.app.inject({
      method: 'POST',
      url: '/api/apps/lantern-study/run',
      headers,
      payload: { values: {} },
    });
    const { runId } = accepted.json() as { runId: string };
    const canceled = await ctx.app.inject({
      method: 'POST',
      url: `/api/apps/lantern-study/runs/${runId}/cancel`,
      headers,
    });
    expect(canceled.statusCode).toBe(200);
    const status = await waitForAppRun('lantern-study', runId);
    expect(status.result?.status).toBe('canceled');

    const unknown = await ctx.app.inject({
      method: 'GET',
      url: '/api/apps/lantern-study/runs/ghost',
      headers,
    });
    expect(unknown.statusCode).toBe(404);
    expect(errorCode(unknown)).toBe('RUN_NOT_FOUND');
  });
});
