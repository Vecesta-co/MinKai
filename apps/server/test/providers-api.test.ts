import { afterEach, describe, expect, it } from 'vitest';
import {
  apiErrorSchema,
  maskedKeySchema,
  providerInfoSchema,
  providerTestResultSchema,
} from '@minkai/shared';
import { createTestApp, type TestContext } from './helpers.js';

let ctx: TestContext | undefined;
const host = { host: '127.0.0.1:8787' };

afterEach(async () => {
  await ctx?.cleanup();
  ctx = undefined;
});

function auth(): Record<string, string> {
  return { ...host, 'x-session-token': ctx?.sessionToken ?? '' };
}

describe('GET /api/providers', () => {
  it('lists mock providers with masked-only key state', async () => {
    ctx = await createTestApp();
    const res = await ctx.app.inject({ method: 'GET', url: '/api/providers', headers: host });
    expect(res.statusCode).toBe(200);
    const providers = (res.json() as unknown[]).map((p) => providerInfoSchema.parse(p));
    expect(providers.map((p) => p.id)).toEqual(['mock-hosted', 'mock-local', 'mock-llm', 'fal', 'replicate', 'higgsfield']);
    const hosted = providers.find((p) => p.id === 'mock-hosted');
    expect(hosted?.status).toBe('needs-key');
    expect(hosted?.key).toBeNull();
    expect(providers.find((p) => p.id === 'mock-local')?.status).toBe('ready');
    const fal = providers.find((p) => p.id === 'fal');
    expect(fal?.status).toBe('needs-key');
    expect(fal?.verification).toBe('contract');
    expect(providers.find((p) => p.id === 'mock-local')?.verification).toBe('mock');
  });
});

describe('POST /api/providers/:id/key', () => {
  it('stores a key and returns only the masked value', async () => {
    ctx = await createTestApp();
    const res = await ctx.app.inject({
      method: 'POST',
      url: '/api/providers/mock-hosted/key',
      headers: auth(),
      payload: { apiKey: 'mock-secret-abcd1234' },
    });
    expect(res.statusCode).toBe(200);
    const masked = maskedKeySchema.parse(res.json());
    expect(masked.providerId).toBe('mock-hosted');
    expect(masked.last4).toBe('1234');
    expect(res.body).not.toContain('mock-secret-abcd1234');

    const list = await ctx.app.inject({ method: 'GET', url: '/api/providers', headers: host });
    const hosted = (list.json() as unknown[]).map((p) => providerInfoSchema.parse(p)).find((p) => p.id === 'mock-hosted');
    expect(hosted?.status).toBe('ready');
    expect(hosted?.key?.last4).toBe('1234');
  });

  it('rejects an unknown provider, a missing token, and an empty key', async () => {
    ctx = await createTestApp();
    const unknown = await ctx.app.inject({
      method: 'POST', url: '/api/providers/nope/key', headers: auth(), payload: { apiKey: 'mock-abcd1234' },
    });
    expect(unknown.statusCode).toBe(404);
    expect(apiErrorSchema.parse(unknown.json()).error.code).toBe('UNKNOWN_PROVIDER');

    const noToken = await ctx.app.inject({
      method: 'POST', url: '/api/providers/mock-hosted/key', headers: host, payload: { apiKey: 'mock-abcd1234' },
    });
    expect(noToken.statusCode).toBe(401);

    const empty = await ctx.app.inject({
      method: 'POST', url: '/api/providers/mock-hosted/key', headers: auth(), payload: { apiKey: '' },
    });
    expect(empty.statusCode).toBe(400);
    expect(apiErrorSchema.parse(empty.json()).error.code).toBe('VALIDATION_ERROR');
  });
});

describe('POST /api/providers/:id/test', () => {
  it('succeeds for a valid stored key and for a keyless provider', async () => {
    ctx = await createTestApp();
    await ctx.app.inject({
      method: 'POST', url: '/api/providers/mock-hosted/key', headers: auth(), payload: { apiKey: 'mock-valid-key-9999' },
    });
    const hosted = await ctx.app.inject({ method: 'POST', url: '/api/providers/mock-hosted/test', headers: auth() });
    expect(providerTestResultSchema.parse(hosted.json())).toEqual({ ok: true });

    const local = await ctx.app.inject({ method: 'POST', url: '/api/providers/mock-local/test', headers: auth() });
    expect(providerTestResultSchema.parse(local.json()).ok).toBe(true);
  });

  it('reports auth failure for a missing or malformed key without leaking it', async () => {
    ctx = await createTestApp();
    const missing = await ctx.app.inject({ method: 'POST', url: '/api/providers/mock-hosted/test', headers: auth() });
    const missingResult = providerTestResultSchema.parse(missing.json());
    expect(missingResult.ok).toBe(false);
    expect(missingResult.code).toBe('auth');

    await ctx.app.inject({
      method: 'POST', url: '/api/providers/mock-hosted/key', headers: auth(), payload: { apiKey: 'bad-key' },
    });
    const bad = await ctx.app.inject({ method: 'POST', url: '/api/providers/mock-hosted/test', headers: auth() });
    const badResult = providerTestResultSchema.parse(bad.json());
    expect(badResult.ok).toBe(false);
    expect(badResult.code).toBe('auth');
    expect(bad.body).not.toContain('bad-key');
  });
});

describe('DELETE /api/providers/:id/key', () => {
  it('removes the key and returns the provider to needs-key', async () => {
    ctx = await createTestApp();
    await ctx.app.inject({
      method: 'POST', url: '/api/providers/mock-hosted/key', headers: auth(), payload: { apiKey: 'mock-delete-me-4321' },
    });
    const del = await ctx.app.inject({ method: 'DELETE', url: '/api/providers/mock-hosted/key', headers: auth() });
    expect(del.statusCode).toBe(204);
    const list = await ctx.app.inject({ method: 'GET', url: '/api/providers', headers: host });
    const hosted = (list.json() as unknown[]).map((p) => providerInfoSchema.parse(p)).find((p) => p.id === 'mock-hosted');
    expect(hosted?.status).toBe('needs-key');
    expect(hosted?.key).toBeNull();
  });
});