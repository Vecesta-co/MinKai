import { afterEach, describe, expect, it } from 'vitest';
import { modelInfoSchema } from '@minkai/shared';
import { createTestApp, type TestContext } from './helpers.js';

let ctx: TestContext | undefined;
const host = { host: '127.0.0.1:8787' };

afterEach(async () => {
  await ctx?.cleanup();
  ctx = undefined;
});

describe('GET /api/models', () => {
  it('returns the catalog with JSON-schema params and defaults', async () => {
    ctx = await createTestApp();
    const res = await ctx.app.inject({ method: 'GET', url: '/api/models', headers: host });
    expect(res.statusCode).toBe(200);
    const models = (res.json() as unknown[]).map((m) => modelInfoSchema.parse(m));
    expect(models.length).toBeGreaterThanOrEqual(5);
    const sd = models.find((m) => m.id === 'sd-1.5');
    expect(sd?.provider).toBe('mock-local');
    expect(sd?.params.type).toBe('object');
    expect(sd?.defaults).toMatchObject({ width: 512, height: 512 });
    expect(sd?.requirement).not.toBeNull();
    const ids = models.map((m) => m.id);
    expect(new Set(ids).size).toBe(ids.length);
  });
});
