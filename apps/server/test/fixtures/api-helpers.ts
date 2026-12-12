import { MockProvider } from '@minkai/providers';
import { jobSchema, type CreateJobBody, type Job } from '@minkai/shared';
import { ProviderRegistry } from '../../src/providers/registry.js';
import type { TestContext } from '../helpers.js';

export const hostHeader = { host: '127.0.0.1:8787' };

export function authHeaders(ctx: TestContext): Record<string, string> {
  return { ...hostHeader, 'x-session-token': ctx.sessionToken };
}

// A registry whose mock-local provider finishes in milliseconds so API tests
// can drive a full generation with real timers instead of waiting seconds.
export function fastRegistry(latencyMs = 5): ProviderRegistry {
  const models = [
    { id: 'sd-1.5', name: 'Stable Diffusion 1.5', capability: 'text-to-image' as const },
    { id: 'wan-2.1-t2v-1.3b', name: 'Wan 2.1 T2V 1.3B', capability: 'text-to-video' as const },
  ];
  const capabilities = ['text-to-image', 'text-to-video'] as const;
  return new ProviderRegistry([
    {
      id: 'mock-local',
      displayName: 'Fast Local',
      kind: 'local',
      requiresKey: false,
      capabilities: [...capabilities],
      models,
      create: () =>
        new MockProvider({
          id: 'mock-local',
          kind: 'local',
          latencyMs,
          capabilities: [...capabilities],
          models,
        }),
    },
  ]);
}

export function jobBody(overrides: Partial<CreateJobBody> = {}): CreateJobBody {
  return {
    providerId: 'mock-local',
    modelId: 'sd-1.5',
    capability: 'text-to-image',
    prompt: 'a quiet harbor',
    params: { width: 64, height: 64, steps: 4, guidance: 7 },
    inputs: [],
    ...overrides,
  };
}

export async function waitForJob(ctx: TestContext, id: string, deadlineMs = 4000): Promise<Job> {
  const start = Date.now();
  for (;;) {
    const res = await ctx.app.inject({
      method: 'GET',
      url: `/api/jobs/${id}`,
      headers: hostHeader,
    });
    const job = jobSchema.parse(res.json());
    if (job.status === 'succeeded' || job.status === 'failed' || job.status === 'canceled')
      return job;
    if (Date.now() - start > deadlineMs) throw new Error(`job ${id} stuck in ${job.status}`);
    await new Promise((resolve) => setTimeout(resolve, 20));
  }
}
