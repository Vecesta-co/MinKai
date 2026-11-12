import { afterEach, describe, expect, it } from 'vitest';
import { apiErrorSchema } from '@minkai/shared';
import { createTestApp, type TestContext } from './helpers.js';

let ctx: TestContext | undefined;

afterEach(async () => {
  await ctx?.cleanup();
  ctx = undefined;
});

describe('error envelope', () => {
  it('returns a VALIDATION_ERROR envelope for an invalid body', async () => {
    ctx = await createTestApp();
    const res = await ctx.app.inject({
      method: 'POST',
      url: '/api/projects',
      headers: { host: '127.0.0.1:8787', 'x-session-token': ctx.sessionToken },
      payload: { name: '' },
    });
    expect(res.statusCode).toBe(400);
    const envelope = apiErrorSchema.parse(res.json());
    expect(envelope.error.code).toBe('VALIDATION_ERROR');
  });

  it('returns an envelope for malformed JSON', async () => {
    ctx = await createTestApp();
    const res = await ctx.app.inject({
      method: 'POST',
      url: '/api/projects',
      headers: {
        host: '127.0.0.1:8787',
        'x-session-token': ctx.sessionToken,
        'content-type': 'application/json',
      },
      payload: '{not json',
    });
    expect(res.statusCode).toBe(400);
    const envelope = apiErrorSchema.parse(res.json());
    expect(envelope.error.code).toBe('HTTP_ERROR');
  });

  it('returns a NOT_FOUND envelope for unknown routes', async () => {
    ctx = await createTestApp();
    const res = await ctx.app.inject({
      method: 'GET',
      url: '/api/does-not-exist',
      headers: { host: '127.0.0.1:8787' },
    });
    expect(res.statusCode).toBe(404);
    const envelope = apiErrorSchema.parse(res.json());
    expect(envelope.error.code).toBe('NOT_FOUND');
  });
});
