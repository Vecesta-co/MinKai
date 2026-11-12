import { afterEach, describe, expect, it } from 'vitest';
import { healthSchema } from '@minkai/shared';
import { createTestApp, type TestContext } from './helpers.js';

let ctx: TestContext | undefined;

afterEach(async () => {
  await ctx?.cleanup();
  ctx = undefined;
});

describe('GET /api/health', () => {
  it('returns a schema-valid health payload', async () => {
    ctx = await createTestApp();
    const res = await ctx.app.inject({
      method: 'GET',
      url: '/api/health',
      headers: { host: '127.0.0.1:8787' },
    });
    expect(res.statusCode).toBe(200);
    const health = healthSchema.parse(res.json());
    expect(health.status).toBe('ok');
    expect(health.version).toBe('0.0.0');
    expect(health.uptimeSeconds).toBeGreaterThanOrEqual(0);
  });
});
