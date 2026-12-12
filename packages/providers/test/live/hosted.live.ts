import { describe, expect, it } from 'vitest';
import { FalProvider } from '../../src/hosted/fal.js';
import { ReplicateProvider } from '../../src/hosted/replicate.js';
import { HiggsfieldProvider } from '../../src/hosted/higgsfield.js';
import type { GenerationRequest, Provider, ProviderPollResult } from '../../src/types.js';

// Opt-in only: this file is *.live.ts, excluded from the default test glob, and
// each suite skips unless its key is present. Never runs in CI. Real network.
const FAL_KEY = process.env.FAL_KEY?.trim();
const REPLICATE_KEY = process.env.REPLICATE_API_TOKEN?.trim();
const HIGGSFIELD_KEY = process.env.HIGGSFIELD_API_KEY?.trim();
const BUDGET_MS = 180_000;

function imageRequest(modelId: string): GenerationRequest {
  return {
    capability: 'text-to-image',
    modelId,
    prompt: 'a red maple leaf on white paper',
    params: { aspect_ratio: '1:1' },
    inputs: [],
    seed: 7,
  };
}

async function runToCompletion(
  provider: Provider,
  request: GenerationRequest,
): Promise<Extract<ProviderPollResult, { status: 'succeeded' }>> {
  const ref = await provider.submit(request);
  const deadline = Date.now() + BUDGET_MS;
  try {
    while (Date.now() < deadline) {
      const polled = await provider.poll(ref);
      if (polled.status === 'succeeded') return polled;
      if (polled.status === 'failed') throw new Error(polled.error.message);
      if (polled.status === 'canceled') throw new Error('provider canceled the job');
      await new Promise((resolve) => setTimeout(resolve, 2_000));
    }
    throw new Error('live generation exceeded the time budget');
  } finally {
    await provider.cancel(ref).catch(() => undefined);
  }
}

describe.skipIf(!FAL_KEY)('fal.ai live', () => {
  it(
    'generates a real image end to end',
    async () => {
      const provider = new FalProvider({ apiKey: FAL_KEY });
      const result = await runToCompletion(provider, imageRequest('fal-ai/flux/schnell'));
      expect(result.result.assets.length).toBeGreaterThan(0);
      expect(result.result.assets[0]?.data.byteLength).toBeGreaterThan(0);
    },
    BUDGET_MS + 10_000,
  );
});

describe.skipIf(!REPLICATE_KEY)('Replicate live', () => {
  it(
    'generates a real image end to end',
    async () => {
      const provider = new ReplicateProvider({ apiKey: REPLICATE_KEY });
      const result = await runToCompletion(
        provider,
        imageRequest('black-forest-labs/flux-schnell'),
      );
      expect(result.result.assets.length).toBeGreaterThan(0);
      expect(result.result.assets[0]?.data.byteLength).toBeGreaterThan(0);
    },
    BUDGET_MS + 10_000,
  );
});

describe.skipIf(!HIGGSFIELD_KEY)('Higgsfield live', () => {
  it(
    'generates a real image end to end',
    async () => {
      const provider = new HiggsfieldProvider({ apiKey: HIGGSFIELD_KEY });
      const result = await runToCompletion(provider, imageRequest('soul-styles'));
      expect(result.result.assets.length).toBeGreaterThan(0);
      expect(result.result.assets[0]?.data.byteLength).toBeGreaterThan(0);
    },
    BUDGET_MS + 10_000,
  );
});
