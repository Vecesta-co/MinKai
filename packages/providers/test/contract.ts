import { describe, expect, it } from 'vitest';
import { capabilitySchema } from '@minkai/shared';
import { isProviderError, ProviderError } from '../src/errors.js';
import type {
  GenerationRequest,
  Provider,
  ProviderCredentials,
  ProviderJobRef,
  ProviderPollResult,
  ProviderStreamEvent,
} from '../src/types.js';

export interface ContractOptions {
  name: string;
  create: () => Provider;
  validCredentials: ProviderCredentials;
  invalidCredentials?: ProviderCredentials;
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function waitForTerminal(
  provider: Provider,
  ref: ProviderJobRef,
): Promise<ProviderPollResult> {
  const deadline = Date.now() + 5000;
  for (;;) {
    const state = await provider.poll(ref);
    if (state.status !== 'queued' && state.status !== 'running') return state;
    if (Date.now() > deadline) throw new Error(`Job ${ref.jobId} did not finish within 5 s`);
    await sleep(10);
  }
}

// Every adapter (mock today, hosted/local/LLM later) must pass this suite.
export function runProviderContract(options: ContractOptions): void {
  const { name, create, validCredentials, invalidCredentials } = options;

  describe(`provider contract: ${name}`, () => {
    it('exposes a non-empty identity, kind, and capabilities', () => {
      const provider = create();
      expect(provider.id.length).toBeGreaterThan(0);
      expect(provider.displayName.length).toBeGreaterThan(0);
      expect(['hosted', 'local', 'llm']).toContain(provider.kind);
      const caps = provider.capabilities();
      expect(caps.length).toBeGreaterThan(0);
      expect(new Set(caps).size).toBe(caps.length);
      for (const cap of caps) expect(capabilitySchema.safeParse(cap).success).toBe(true);
    });

    it('lists models with unique ids and declared capabilities', async () => {
      const provider = create();
      const models = await provider.listModels();
      expect(models.length).toBeGreaterThan(0);
      expect(new Set(models.map((model) => model.id)).size).toBe(models.length);
      const caps = provider.capabilities();
      for (const model of models) {
        expect(model.name.length).toBeGreaterThan(0);
        expect(caps).toContain(model.capability);
      }
    });

    it('accepts valid credentials', async () => {
      await expect(create().validateCredentials(validCredentials)).resolves.toBeUndefined();
    });

    if (invalidCredentials) {
      it('rejects invalid credentials with an auth error', async () => {
        const provider = create();
        await expect(provider.validateCredentials(invalidCredentials)).rejects.toSatisfy(
          (error: unknown) => isProviderError(error) && error.code === 'auth' && !error.retryable,
        );
      });
    }

    it('rejects an unknown model with invalid-input', async () => {
      const provider = create();
      const models = await provider.listModels();
      const request: GenerationRequest = {
        capability: models[0]?.capability ?? 'text-to-image',
        modelId: 'no-such-model',
        prompt: 'contract probe',
        params: {},
        inputs: [],
      };
      await expect(provider.submit(request)).rejects.toSatisfy(
        (error: unknown) => isProviderError(error) && error.code === 'invalid-input',
      );
    });

    it('rejects an unsupported capability with unsupported', async () => {
      const provider = create();
      const caps = provider.capabilities();
      const unsupported = capabilitySchema.options.find((cap) => !caps.includes(cap));
      expect(unsupported).toBeDefined();
      const models = await provider.listModels();
      const request: GenerationRequest = {
        capability: unsupported ?? 'audio',
        modelId: models[0]?.id ?? 'unknown',
        prompt: 'contract probe',
        params: {},
        inputs: [],
      };
      await expect(provider.submit(request)).rejects.toSatisfy(
        (error: unknown) =>
          isProviderError(error) && error.code === 'unsupported' && !error.retryable,
      );
    });

    it('runs a generation to a schema-shaped success', async () => {
      const provider = create();
      const models = await provider.listModels();
      const model = models[0];
      expect(model).toBeDefined();
      if (!model) return;
      const isImage = model.capability === 'text-to-image';
      const request: GenerationRequest = {
        capability: model.capability,
        modelId: model.id,
        prompt: 'a quiet harbor at dawn',
        params: isImage ? { width: 32, height: 32 } : {},
        inputs: [],
        seed: 7,
      };
      const ref = await provider.submit(request);
      expect(ref.providerId).toBe(provider.id);
      expect(ref.jobId.length).toBeGreaterThan(0);
      const state = await waitForTerminal(provider, ref);
      expect(state.status).toBe('succeeded');
      if (state.status !== 'succeeded') return;
      expect(Array.isArray(state.result.assets)).toBe(true);
      expect(typeof state.result.metadata).toBe('object');
      if (isImage) {
        expect(state.result.assets.length).toBeGreaterThan(0);
        const asset = state.result.assets[0];
        expect(asset?.kind).toBe('image');
        expect(asset?.mimeType.startsWith('image/')).toBe(true);
        expect(asset?.data.byteLength ?? 0).toBeGreaterThan(0);
      } else {
        expect(typeof state.result.metadata.text).toBe('string');
      }
      if (state.result.cost) {
        expect(state.result.cost.amount).toBeGreaterThanOrEqual(0);
        expect(state.result.cost.currency.length).toBeGreaterThan(0);
      }
    });

    it('cancel resolves and the job reaches a terminal state', async () => {
      const provider = create();
      const models = await provider.listModels();
      const model = models[0];
      expect(model).toBeDefined();
      if (!model) return;
      const ref = await provider.submit({
        capability: model.capability,
        modelId: model.id,
        prompt: 'cancel probe',
        params: model.capability === 'text-to-image' ? { width: 32, height: 32 } : {},
        inputs: [],
      });
      await expect(provider.cancel(ref)).resolves.toBeUndefined();
      const state = await waitForTerminal(provider, ref);
      expect(['canceled', 'succeeded']).toContain(state.status);
    });

    it('rejects polling and canceling an unknown ref with invalid-input', async () => {
      const provider = create();
      const ref: ProviderJobRef = { providerId: provider.id, jobId: 'no-such-job' };
      await expect(provider.poll(ref)).rejects.toSatisfy(
        (error: unknown) => isProviderError(error) && error.code === 'invalid-input',
      );
      await expect(provider.cancel(ref)).rejects.toSatisfy(
        (error: unknown) => isProviderError(error) && error.code === 'invalid-input',
      );
    });

    it('stream, when implemented, ends with a terminal event', async () => {
      const provider = create();
      if (!provider.stream) return;
      const models = await provider.listModels();
      const model = models[0];
      expect(model).toBeDefined();
      if (!model) return;
      const ref = await provider.submit({
        capability: model.capability,
        modelId: model.id,
        prompt: 'stream probe',
        params: model.capability === 'text-to-image' ? { width: 32, height: 32 } : {},
        inputs: [],
      });
      const events: ProviderStreamEvent[] = [];
      for await (const event of provider.stream(ref)) events.push(event);
      expect(events.length).toBeGreaterThan(0);
      const last = events[events.length - 1];
      expect(['succeeded', 'failed', 'canceled']).toContain(last?.type);
      for (const event of events.slice(0, -1)) {
        expect(event.type).toBe('progress');
        if (event.type === 'progress') {
          expect(event.progress).toBeGreaterThanOrEqual(0);
          expect(event.progress).toBeLessThanOrEqual(1);
        }
      }
    });

    it('normalizes errors through the taxonomy', () => {
      const error = new ProviderError('rate-limit', 'slow down');
      expect(error.retryable).toBe(true);
      expect(error.toInfo()).toEqual({ code: 'rate-limit', message: 'slow down', retryable: true });
    });
  });
}
