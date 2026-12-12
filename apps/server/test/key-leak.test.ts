import type { ServerResponse } from 'node:http';
import { afterEach, describe, expect, it } from 'vitest';
import { eq } from 'drizzle-orm';
import { MockProvider, ProviderError, type ProviderCredentials } from '@minkai/providers';
import { jobSchema } from '@minkai/shared';
import { providerKeys } from '../src/db/schema.js';
import {
  mockProviderDefinitions,
  ProviderRegistry,
  type ProviderDefinition,
} from '../src/providers/registry.js';
import { authHeaders, hostHeader, jobBody, waitForJob } from './fixtures/api-helpers.js';
import { createTestApp, type TestContext } from './helpers.js';

// A provider that deliberately echoes the secret in its error, to prove the API
// redaction guard holds even when an adapter misbehaves.
class LeakyProvider extends MockProvider {
  async validateCredentials(credentials: ProviderCredentials): Promise<void> {
    throw new ProviderError('auth', `Rejected key ${credentials.apiKey ?? ''}`);
  }
}

const CANARY = 'mock-CANARY-SECRET-0123456789abcdef';

let ctx: TestContext | undefined;

afterEach(async () => {
  await ctx?.cleanup();
  ctx = undefined;
});

function leakyRegistry(): ProviderRegistry {
  const leaky: ProviderDefinition = {
    id: 'leaky',
    displayName: 'Leaky',
    kind: 'hosted',
    requiresKey: true,
    capabilities: ['text-to-image'],
    models: [{ id: 'leaky-image', name: 'Leaky Image', capability: 'text-to-image' }],
    create: () =>
      new LeakyProvider({ id: 'leaky', kind: 'hosted', requireKey: true, latencyMs: 5 }),
  };
  return new ProviderRegistry([...mockProviderDefinitions(), leaky]);
}

describe('API key leak gate', () => {
  it('never exposes a key in any response, SSE event, log line, or at rest', async () => {
    ctx = await createTestApp({}, undefined, leakyRegistry());
    const bodies: string[] = [];
    const sseChunks: string[] = [];
    const record = (body: string): void => {
      bodies.push(body);
    };

    const fakeRes = {
      writeHead: () => undefined,
      write: (chunk: string) => {
        sseChunks.push(chunk);
        return true;
      },
      on: () => undefined,
      end: () => undefined,
    } as unknown as ServerResponse;
    ctx.sse.addClient(fakeRes);

    // Configure the canary for a well-behaved provider and a leaky one.
    for (const id of ['mock-hosted', 'leaky']) {
      const res = await ctx.app.inject({
        method: 'POST',
        url: `/api/providers/${id}/key`,
        headers: authHeaders(ctx),
        payload: { apiKey: CANARY },
      });
      record(res.body);
      expect(res.statusCode).toBe(200);
    }

    const list = await ctx.app.inject({
      method: 'GET',
      url: '/api/providers',
      headers: hostHeader,
    });
    record(list.body);
    const models = await ctx.app.inject({ method: 'GET', url: '/api/models', headers: hostHeader });
    record(models.body);

    // Happy path: the leaky provider's error message must be redacted.
    const leakyTest = await ctx.app.inject({
      method: 'POST',
      url: '/api/providers/leaky/test',
      headers: authHeaders(ctx),
    });
    record(leakyTest.body);
    expect(leakyTest.json().ok).toBe(false);
    const hostedTest = await ctx.app.inject({
      method: 'POST',
      url: '/api/providers/mock-hosted/test',
      headers: authHeaders(ctx),
    });
    record(hostedTest.body);
    expect(hostedTest.json().ok).toBe(true);

    // Run a real job through the keyed provider so submit/poll/succeed all touch the key.
    const created = await ctx.app.inject({
      method: 'POST',
      url: '/api/jobs',
      headers: authHeaders(ctx),
      payload: jobBody({ providerId: 'mock-hosted', modelId: 'mock-image' }),
    });
    record(created.body);
    const job = jobSchema.parse(created.json());
    const done = await waitForJob(ctx, job.id);
    expect(done.status).toBe('succeeded');

    for (const url of [
      '/api/jobs',
      `/api/jobs/${job.id}`,
      '/api/assets',
      `/api/assets?jobId=${job.id}`,
    ]) {
      const res = await ctx.app.inject({ method: 'GET', url, headers: hostHeader });
      record(res.body);
    }

    const del = await ctx.app.inject({
      method: 'DELETE',
      url: '/api/providers/mock-hosted/key',
      headers: authHeaders(ctx),
    });
    record(del.body);

    // The grep-style gate: the full secret appears nowhere outside the vault.
    const haystack = [...bodies, ...sseChunks, ...ctx.logLines].join('\n');
    expect(haystack).not.toContain(CANARY);
    expect(sseChunks.join('')).not.toContain(CANARY);
    expect(ctx.logLines.join('\n')).not.toContain(CANARY);

    // At rest the key is ciphertext, never the plaintext canary.
    const rows = await ctx.db
      .select()
      .from(providerKeys)
      .where(eq(providerKeys.providerId, 'leaky'));
    expect(rows[0]?.envelope).not.toContain(CANARY);
    expect(rows[0]?.last4).toBe(CANARY.slice(-4));
  });
});
