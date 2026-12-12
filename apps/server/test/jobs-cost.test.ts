import { afterEach, describe, expect, it } from 'vitest';
import type {
  GenerationRequest,
  Provider,
  ProviderCredentials,
  ProviderJobRef,
  ProviderModel,
  ProviderPollResult,
} from '@minkai/providers';
import { jobSchema, type Capability } from '@minkai/shared';
import type { ProviderDefinition } from '../src/providers/registry.js';
import { body, cleanupHarness, makeHarness, status } from './fixtures/engine-harness.js';

afterEach(cleanupHarness);

// A provider that reports a credit cost so we can prove the cost survives the
// engine -> DB -> Job contract path. The Mock provider reports no cost.
class CostProvider implements Provider {
  readonly id = 'cost-provider';
  readonly displayName = 'Cost Provider';
  readonly kind = 'hosted' as const;
  capabilities(): Capability[] {
    return ['text-to-image'];
  }
  async listModels(): Promise<ProviderModel[]> {
    return [{ id: 'cost-model', name: 'Cost Model', capability: 'text-to-image' }];
  }
  async validateCredentials(_credentials: ProviderCredentials): Promise<void> {}
  async submit(_request: GenerationRequest): Promise<ProviderJobRef> {
    return { providerId: this.id, jobId: 'job-1' };
  }
  async poll(_ref: ProviderJobRef): Promise<ProviderPollResult> {
    return {
      status: 'succeeded',
      result: { assets: [], metadata: {}, cost: { amount: 3, currency: 'credits' } },
    };
  }
  async cancel(_ref: ProviderJobRef): Promise<void> {}
}

const costDef: ProviderDefinition = {
  id: 'cost-provider',
  displayName: 'Cost Provider',
  kind: 'hosted',
  requiresKey: false,
  capabilities: ['text-to-image'],
  models: [{ id: 'cost-model', name: 'Cost Model', capability: 'text-to-image' }],
  create: () => new CostProvider(),
};

describe('JobEngine cost surfacing', () => {
  it('persists a provider-reported cost and exposes it on the Job contract', async () => {
    const h = await makeHarness({ defs: [costDef], concurrency: { 'cost-provider': 1 } });
    const job = await h.engine.createJob(
      body({ providerId: 'cost-provider', modelId: 'cost-model', params: {} }),
    );
    await h.engine.tick();
    await h.engine.tick();
    const done = await status(h.db, job.id);
    expect(done.status).toBe('succeeded');
    expect(done.cost).toEqual({ amount: 3, currency: 'credits' });
    expect(jobSchema.parse(done).cost).toEqual({ amount: 3, currency: 'credits' });
  });

  it('reports a null cost when the provider returns none', async () => {
    const h = await makeHarness({ latencyMs: 5 });
    const job = await h.engine.createJob(body());
    await h.engine.tick();
    h.advance(20);
    await h.engine.tick();
    const done = await status(h.db, job.id);
    expect(done.status).toBe('succeeded');
    expect(done.cost).toBeNull();
    expect(jobSchema.parse(done).cost).toBeNull();
  });
});
