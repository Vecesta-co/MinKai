import { afterEach, describe, expect, it } from 'vitest';
import {
  apiErrorSchema,
  MAX_JSON_BYTES,
  presetFileSchema,
  presetSchema,
  type CreatePresetBody,
  type PresetFile,
} from '@minkai/shared';
import { authHeaders, hostHeader } from './fixtures/api-helpers.js';
import { createTestApp, type TestContext } from './helpers.js';
import { presets } from '../src/db/schema.js';

let ctx: TestContext | undefined;

afterEach(async () => {
  await ctx?.cleanup();
  ctx = undefined;
});

function presetBody(overrides: Partial<CreatePresetBody> = {}): CreatePresetBody {
  return {
    name: 'Amber Window',
    prompt: 'A quiet reading corner beside an amber-lit window',
    negativePrompt: 'blurry, cluttered',
    providerId: 'mock-local',
    modelId: 'sd-1.5',
    capability: 'text-to-image',
    params: { width: 64, height: 64, steps: 4, guidance: 7 },
    inputs: [],
    seed: 42,
    tags: [' Night ', 'night', 'Portrait'],
    favorite: false,
    ...overrides,
  };
}

function presetFile(): PresetFile {
  return {
    version: 1,
    presets: [
      {
        ...presetBody({ name: 'Harbor Notes', tags: ['harbor'] }),
        id: 'harbor-notes',
        createdAt: '2026-01-02T03:04:05.000Z',
        updatedAt: '2026-01-02T03:04:05.000Z',
      },
    ],
  };
}

function errorCode(response: { json(): unknown }): string {
  return apiErrorSchema.parse(response.json()).error.code;
}

describe('Preset library API', () => {
  it('creates, searches, updates, favorites and deletes presets', async () => {
    ctx = await createTestApp();
    const headers = authHeaders(ctx);
    const created = await ctx.app.inject({
      method: 'POST',
      url: '/api/presets',
      headers,
      payload: presetBody(),
    });
    expect(created.statusCode).toBe(201);
    const preset = presetSchema.parse(created.json());
    expect(preset.tags).toEqual(['night', 'portrait']);

    const listed = await ctx.app.inject({
      method: 'GET',
      url: '/api/presets?q=amber&tag=NIGHT&favorite=false&limit=5',
      headers,
    });
    expect(listed.statusCode).toBe(200);
    expect(presetSchema.array().parse(listed.json())).toEqual([preset]);

    const updated = await ctx.app.inject({
      method: 'PATCH',
      url: `/api/presets/${preset.id}`,
      headers,
      payload: { name: 'Amber Window II', params: { ...preset.params, steps: 8 } },
    });
    expect(updated.statusCode).toBe(200);
    expect(updated.json()).toMatchObject({
      id: preset.id,
      name: 'Amber Window II',
      createdAt: preset.createdAt,
      params: { steps: 8 },
    });

    const favorite = await ctx.app.inject({
      method: 'PATCH',
      url: `/api/presets/${preset.id}/favorite`,
      headers,
      payload: { favorite: true },
    });
    expect(favorite.statusCode).toBe(200);
    expect(favorite.json()).toMatchObject({ favorite: true });
    const favorites = await ctx.app.inject({
      method: 'GET',
      url: '/api/presets?favorite=true',
      headers,
    });
    expect(presetSchema.array().parse(favorites.json())).toHaveLength(1);

    const removed = await ctx.app.inject({
      method: 'DELETE',
      url: `/api/presets/${preset.id}`,
      headers,
    });
    expect(removed.statusCode).toBe(204);
    const missing = await ctx.app.inject({
      method: 'GET',
      url: `/api/presets/${preset.id}`,
      headers,
    });
    expect(missing.statusCode).toBe(404);
    expect(errorCode(missing)).toBe('PRESET_NOT_FOUND');
  });

  it('exports and re-imports an identical preset on a clean install', async () => {
    ctx = await createTestApp();
    const headers = authHeaders(ctx);
    const created = await ctx.app.inject({
      method: 'POST',
      url: '/api/presets',
      headers,
      payload: presetBody(),
    });
    const original = presetSchema.parse(created.json());
    const exported = await ctx.app.inject({ method: 'GET', url: '/api/presets/export', headers });
    expect(exported.statusCode).toBe(200);
    expect(exported.headers['content-type']).toContain('application/json');
    expect(exported.headers['content-disposition']).toContain('minkai-presets.json');
    const content = exported.body;
    expect(presetFileSchema.parse(JSON.parse(content)).presets).toEqual([original]);

    await ctx.cleanup();
    ctx = undefined;
    ctx = await createTestApp();
    const cleanHeaders = authHeaders(ctx);
    const imported = await ctx.app.inject({
      method: 'POST',
      url: '/api/presets/import',
      headers: cleanHeaders,
      payload: { content },
    });
    expect(imported.statusCode).toBe(200);
    expect(imported.json()).toEqual({ imported: 1 });
    const restored = await ctx.app.inject({
      method: 'GET',
      url: `/api/presets/${original.id}`,
      headers: cleanHeaders,
    });
    expect(presetSchema.parse(restored.json())).toEqual(original);
  });

  it('rejects malformed, oversized, malicious and model-invalid files without saving them', async () => {
    ctx = await createTestApp();
    const headers = authHeaders(ctx);
    const malicious = presetFile();
    malicious.presets[0]!.name = '<script>alert(1)</script>';
    const unknownModel = presetFile();
    unknownModel.presets[0]!.modelId = 'missing-model';
    const invalidParams = presetFile();
    invalidParams.presets[0]!.params = { width: 4, height: 64, steps: 4, guidance: 7 };

    const cases = [
      { content: '{', code: 'INVALID_PRESET_FILE' },
      { content: 'é'.repeat(MAX_JSON_BYTES / 2 + 1), code: 'PRESET_TOO_LARGE' },
      { content: JSON.stringify(malicious), code: 'INVALID_PRESET_FILE' },
      { content: JSON.stringify(unknownModel), code: 'UNKNOWN_MODEL' },
      { content: JSON.stringify(invalidParams), code: 'INVALID_PRESET_PARAMS' },
    ];
    for (const testCase of cases) {
      const response = await ctx.app.inject({
        method: 'POST',
        url: '/api/presets/import',
        headers,
        payload: { content: testCase.content },
      });
      expect(response.statusCode).toBe(400);
      expect(errorCode(response)).toBe(testCase.code);
    }
    const listed = await ctx.app.inject({ method: 'GET', url: '/api/presets', headers });
    expect(listed.json()).toEqual([]);
  });

  it('reports an oversized export clearly and supports filtered exports', async () => {
    ctx = await createTestApp();
    const timestamp = '2026-01-02T03:04:05.000Z';
    const rows = Array.from({ length: 70 }, (_, index) =>
      presetSchema.parse({
        ...presetBody({ name: index === 0 ? 'Needle' : 'Large preset', prompt: 'x'.repeat(7000) }),
        id: `large-${index}`,
        createdAt: timestamp,
        updatedAt: timestamp,
      }),
    );
    await ctx.db.insert(presets).values(
      rows.map((preset) => ({
        id: preset.id,
        definition: JSON.stringify(preset),
        createdAt: preset.createdAt,
        updatedAt: preset.updatedAt,
      })),
    );

    const oversized = await ctx.app.inject({
      method: 'GET',
      url: '/api/presets/export',
      headers: hostHeader,
    });
    expect(oversized.statusCode).toBe(413);
    expect(errorCode(oversized)).toBe('PRESET_EXPORT_TOO_LARGE');
    const filtered = await ctx.app.inject({
      method: 'GET',
      url: '/api/presets/export?q=needle',
      headers: hostHeader,
    });
    expect(filtered.statusCode).toBe(200);
    expect(presetFileSchema.parse(JSON.parse(filtered.body)).presets).toHaveLength(1);
  });

  it('rejects a conflicting import before writing any preset', async () => {
    ctx = await createTestApp();
    const headers = authHeaders(ctx);
    const created = await ctx.app.inject({
      method: 'POST',
      url: '/api/presets',
      headers,
      payload: presetBody(),
    });
    const existing = presetSchema.parse(created.json());
    const file = presetFile();
    file.presets.push(
      { ...existing, name: 'Would be new' },
      {
        ...presetBody({ name: 'New preset' }),
        id: 'new-preset',
        createdAt: '2026-01-02T03:04:05.000Z',
        updatedAt: '2026-01-02T03:04:05.000Z',
      },
    );
    const response = await ctx.app.inject({
      method: 'POST',
      url: '/api/presets/import',
      headers,
      payload: { content: JSON.stringify(file) },
    });
    expect(response.statusCode).toBe(409);
    expect(errorCode(response)).toBe('PRESET_EXISTS');
    const listed = await ctx.app.inject({ method: 'GET', url: '/api/presets', headers });
    expect(presetSchema.array().parse(listed.json())).toEqual([existing]);
  });

  it('requires authentication for preset mutations', async () => {
    ctx = await createTestApp();
    const response = await ctx.app.inject({
      method: 'POST',
      url: '/api/presets',
      headers: hostHeader,
      payload: presetBody(),
    });
    expect(response.statusCode).toBe(401);
  });
});
