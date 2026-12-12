import { fileURLToPath } from 'node:url';
import { afterEach, describe, expect, it } from 'vitest';
import {
  apiErrorSchema,
  exportEnvelopeSchema,
  projectDocumentSchema,
  type CanvasGraph,
  type ExportEnvelope,
} from '@minkai/shared';
import { openDb } from '../src/db/index.js';
import { runMigrations } from '../src/db/migrate.js';
import { authHeaders, hostHeader } from './fixtures/api-helpers.js';
import { createTestApp, type TestContext } from './helpers.js';

const migrationsFolder = fileURLToPath(new URL('../drizzle', import.meta.url));
const MAX_DOCUMENT_BYTES = 512 * 1024;

let ctx: TestContext | undefined;

afterEach(async () => {
  await ctx?.cleanup();
  ctx = undefined;
});

function graphWithText(text: string): CanvasGraph {
  return {
    version: 2,
    nodes: [
      { id: 'prompt', type: 'prompt', position: { x: 0, y: 0 }, data: { text } },
      {
        id: 'generate',
        type: 'model',
        position: { x: 260, y: 0 },
        data: { modelId: 'sd-1.5', params: { width: 64, height: 64 } },
      },
      { id: 'output', type: 'output', position: { x: 520, y: 0 }, data: {} },
    ],
    edges: [
      {
        id: 'prompt-text',
        source: 'prompt',
        sourcePort: 'text',
        target: 'generate',
        targetPort: 'prompt',
      },
      {
        id: 'generate-image',
        source: 'generate',
        sourcePort: 'result',
        target: 'output',
        targetPort: 'image',
      },
    ],
  };
}

function oversizedGraph(): CanvasGraph {
  return {
    version: 2,
    nodes: [
      {
        id: 'prompt',
        type: 'prompt',
        position: { x: 0, y: 0 },
        data: { text: 'x'.repeat(MAX_DOCUMENT_BYTES + 1024) },
      },
    ],
    edges: [],
  };
}

function errorCode(response: { json(): unknown }): string {
  return apiErrorSchema.parse(response.json()).error.code;
}

describe('Project persistence API', () => {
  it('creates, lists, reads, updates and deletes a project document', async () => {
    ctx = await createTestApp();
    const headers = authHeaders(ctx);
    const graph = graphWithText('a quiet harbor at dawn');

    const created = await ctx.app.inject({
      method: 'POST',
      url: '/api/projects',
      headers,
      payload: { name: 'Harbor', graph },
    });
    expect(created.statusCode).toBe(201);
    const project = projectDocumentSchema.parse(created.json());
    expect(project).toMatchObject({ name: 'Harbor', revision: 0, graph });
    expect(project.id).toEqual(expect.any(String));

    const listed = await ctx.app.inject({
      method: 'GET',
      url: '/api/projects',
      headers: hostHeader,
    });
    expect(listed.statusCode).toBe(200);
    expect(projectDocumentSchema.array().parse(listed.json())).toEqual([project]);

    const fetched = await ctx.app.inject({
      method: 'GET',
      url: `/api/projects/${project.id}`,
      headers: hostHeader,
    });
    expect(fetched.statusCode).toBe(200);
    expect(projectDocumentSchema.parse(fetched.json())).toEqual(project);

    const nextGraph = graphWithText('a bright harbor at noon');
    const updated = await ctx.app.inject({
      method: 'PUT',
      url: `/api/projects/${project.id}`,
      headers,
      payload: { name: 'Harbor 2', graph: nextGraph, expectedRevision: 0 },
    });
    expect(updated.statusCode).toBe(200);
    const revised = projectDocumentSchema.parse(updated.json());
    expect(revised).toMatchObject({ name: 'Harbor 2', revision: 1, graph: nextGraph });
    expect(revised.updatedAt >= project.updatedAt).toBe(true);

    const removed = await ctx.app.inject({
      method: 'DELETE',
      url: `/api/projects/${project.id}`,
      headers,
    });
    expect(removed.statusCode).toBe(204);

    const missing = await ctx.app.inject({
      method: 'GET',
      url: `/api/projects/${project.id}`,
      headers: hostHeader,
    });
    expect(missing.statusCode).toBe(404);
    expect(errorCode(missing)).toBe('PROJECT_NOT_FOUND');
  });

  it('rejects a stale expectedRevision with 409 and leaves the document untouched', async () => {
    ctx = await createTestApp();
    const headers = authHeaders(ctx);
    const created = await ctx.app.inject({
      method: 'POST',
      url: '/api/projects',
      headers,
      payload: { name: 'Revisioned', graph: graphWithText('first') },
    });
    const project = projectDocumentSchema.parse(created.json());

    const first = await ctx.app.inject({
      method: 'PUT',
      url: `/api/projects/${project.id}`,
      headers,
      payload: { graph: graphWithText('saved once'), expectedRevision: 0 },
    });
    expect(first.statusCode).toBe(200);
    expect(projectDocumentSchema.parse(first.json()).revision).toBe(1);

    const stale = await ctx.app.inject({
      method: 'PUT',
      url: `/api/projects/${project.id}`,
      headers,
      payload: { graph: graphWithText('stale writer'), expectedRevision: 0 },
    });
    expect(stale.statusCode).toBe(409);
    expect(errorCode(stale)).toBe('REVISION_CONFLICT');

    const after = await ctx.app.inject({
      method: 'GET',
      url: `/api/projects/${project.id}`,
      headers: hostHeader,
    });
    const current = projectDocumentSchema.parse(after.json());
    expect(current.revision).toBe(1);
    expect(current.graph).toEqual(graphWithText('saved once'));
  });

  it('enforces the 512 KiB document cap on create and update', async () => {
    ctx = await createTestApp();
    const headers = authHeaders(ctx);

    const tooLarge = await ctx.app.inject({
      method: 'POST',
      url: '/api/projects',
      headers,
      payload: { name: 'Too large', graph: oversizedGraph() },
    });
    expect(tooLarge.statusCode).toBe(400);
    expect(errorCode(tooLarge)).toBe('PROJECT_TOO_LARGE');

    const created = await ctx.app.inject({
      method: 'POST',
      url: '/api/projects',
      headers,
      payload: { name: 'Small enough', graph: graphWithText('ok') },
    });
    const project = projectDocumentSchema.parse(created.json());

    const updateTooLarge = await ctx.app.inject({
      method: 'PUT',
      url: `/api/projects/${project.id}`,
      headers,
      payload: { graph: oversizedGraph(), expectedRevision: 0 },
    });
    expect(updateTooLarge.statusCode).toBe(400);
    expect(errorCode(updateTooLarge)).toBe('PROJECT_TOO_LARGE');
  });

  it('imports an exported envelope as a new project with a fresh identity', async () => {
    ctx = await createTestApp();
    const headers = authHeaders(ctx);
    const graph = graphWithText('an exported harbor');
    const created = await ctx.app.inject({
      method: 'POST',
      url: '/api/projects',
      headers,
      payload: { name: 'Export source', graph },
    });
    const source = projectDocumentSchema.parse(created.json());

    const exported = await ctx.app.inject({
      method: 'GET',
      url: `/api/projects/${source.id}/export`,
      headers: hostHeader,
    });
    expect(exported.statusCode).toBe(200);
    const envelope = exportEnvelopeSchema.parse(exported.json());
    expect(envelope).toMatchObject({
      format: 'minkai-project',
      formatVersion: 1,
      name: 'Export source',
      graph,
    });

    const imported = await ctx.app.inject({
      method: 'POST',
      url: '/api/projects/import',
      headers,
      payload: envelope as ExportEnvelope,
    });
    expect(imported.statusCode).toBe(201);
    const copy = projectDocumentSchema.parse(imported.json());
    expect(copy.id).not.toBe(source.id);
    expect(copy).toMatchObject({ name: 'Export source', revision: 0, graph });
  });

  it('rejects an invalid graph v2 and an oversized import envelope', async () => {
    ctx = await createTestApp();
    const headers = authHeaders(ctx);

    const invalid: ExportEnvelope = {
      format: 'minkai-project',
      formatVersion: 1,
      name: 'Invalid',
      graph: {
        version: 2,
        nodes: [
          { id: 'prompt', type: 'prompt', position: { x: 0, y: 0 }, data: { text: 'text' } },
          { id: 'output', type: 'output', position: { x: 200, y: 0 }, data: {} },
        ],
        edges: [
          {
            id: 'bad',
            source: 'prompt',
            sourcePort: 'text',
            target: 'output',
            targetPort: 'image',
          },
        ],
      },
    };
    const invalidResponse = await ctx.app.inject({
      method: 'POST',
      url: '/api/projects/import',
      headers,
      payload: invalid,
    });
    expect(invalidResponse.statusCode).toBe(400);
    expect(errorCode(invalidResponse)).toBe('VALIDATION_ERROR');

    const oversized: ExportEnvelope = {
      format: 'minkai-project',
      formatVersion: 1,
      name: 'Oversized',
      graph: oversizedGraph(),
    };
    const oversizedResponse = await ctx.app.inject({
      method: 'POST',
      url: '/api/projects/import',
      headers,
      payload: oversized,
    });
    expect(oversizedResponse.statusCode).toBe(400);
    expect(errorCode(oversizedResponse)).toBe('PROJECT_TOO_LARGE');
  });

  it('duplicates a project with the graph copied and revision reset', async () => {
    ctx = await createTestApp();
    const headers = authHeaders(ctx);
    const graph = graphWithText('duplicate me');
    const created = await ctx.app.inject({
      method: 'POST',
      url: '/api/projects',
      headers,
      payload: { name: 'Original', graph },
    });
    const source = projectDocumentSchema.parse(created.json());
    await ctx.app.inject({
      method: 'PUT',
      url: `/api/projects/${source.id}`,
      headers,
      payload: { graph: graphWithText('revised before copy'), expectedRevision: 0 },
    });

    const duplicated = await ctx.app.inject({
      method: 'POST',
      url: `/api/projects/${source.id}/duplicate`,
      headers,
    });
    expect(duplicated.statusCode).toBe(201);
    const copy = projectDocumentSchema.parse(duplicated.json());
    expect(copy.id).not.toBe(source.id);
    expect(copy.name).toBe('Original (copy)');
    expect(copy.revision).toBe(0);
    expect(copy.graph).toEqual(graphWithText('revised before copy'));

    const listed = await ctx.app.inject({
      method: 'GET',
      url: '/api/projects',
      headers: hostHeader,
    });
    expect(projectDocumentSchema.array().parse(listed.json())).toHaveLength(2);
  });

  it('rejects exporting a project that has no graph with PROJECT_EMPTY', async () => {
    ctx = await createTestApp();
    const headers = authHeaders(ctx);
    const created = await ctx.app.inject({
      method: 'POST',
      url: '/api/projects',
      headers,
      payload: { name: 'Empty' },
    });
    expect(created.statusCode).toBe(201);
    const project = projectDocumentSchema.parse(created.json());
    expect(project.graph).toBeNull();

    const exported = await ctx.app.inject({
      method: 'GET',
      url: `/api/projects/${project.id}/export`,
      headers: hostHeader,
    });
    expect(exported.statusCode).toBe(400);
    expect(errorCode(exported)).toBe('PROJECT_EMPTY');
  });

  it('applies migration 0008 on a fresh in-memory database', async () => {
    const { db, client } = openDb(':memory:');
    try {
      await runMigrations(db, migrationsFolder);
      const info = await client.execute("PRAGMA table_info('projects')");
      const columns = new Map(info.rows.map((row) => [String(row.name), row]));
      expect(columns.has('graph')).toBe(true);
      expect(columns.has('revision')).toBe(true);
      const revision = columns.get('revision');
      expect(Number(revision?.notnull)).toBe(1);
      expect(Number(revision?.dflt_value)).toBe(0);
    } finally {
      client.close();
    }
  });
});
