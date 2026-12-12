import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { PNG } from 'pngjs';
import { ProviderError } from '../src/errors.js';
import { MockProvider } from '../src/mock.js';
import type { GenerationRequest } from '../src/types.js';
import { runProviderContract } from './contract.js';

runProviderContract({
  name: 'mock demo (no key)',
  create: () => new MockProvider({ id: 'mock-demo', displayName: 'Mock Demo', latencyMs: 5 }),
  validCredentials: {},
});

runProviderContract({
  name: 'mock hosted (key required)',
  create: () =>
    new MockProvider({
      id: 'mock-hosted',
      displayName: 'Mock Hosted',
      kind: 'hosted',
      requireKey: true,
      latencyMs: 5,
    }),
  validCredentials: { apiKey: 'mock-key-1234' },
  invalidCredentials: {},
});

runProviderContract({
  name: 'mock llm (key required)',
  create: () =>
    new MockProvider({
      id: 'mock-llm',
      displayName: 'Mock LLM',
      kind: 'llm',
      requireKey: true,
      latencyMs: 5,
    }),
  validCredentials: { apiKey: 'mock-key-1234' },
  invalidCredentials: { apiKey: 'wrong' },
});

function imageRequest(overrides: Partial<GenerationRequest> = {}): GenerationRequest {
  return {
    capability: 'text-to-image',
    modelId: 'mock-image',
    prompt: 'a quiet harbor at dawn',
    params: { width: 32, height: 32 },
    inputs: [],
    seed: 7,
    ...overrides,
  };
}

async function runToSuccess(
  provider: MockProvider,
  request: GenerationRequest,
): Promise<Uint8Array> {
  const ref = await provider.submit(request);
  for (;;) {
    const state = await provider.poll(ref);
    if (state.status === 'succeeded') {
      const data = state.result.assets[0]?.data;
      if (!data) throw new Error('expected an image asset');
      return data;
    }
    if (state.status !== 'running' && state.status !== 'queued') {
      throw new Error(`unexpected terminal status ${state.status}`);
    }
    await new Promise((resolve) => setTimeout(resolve, 2));
  }
}

describe('MockProvider determinism', () => {
  it('produces identical bytes for identical requests', async () => {
    const provider = new MockProvider({ latencyMs: 1 });
    const a = await runToSuccess(provider, imageRequest());
    const b = await runToSuccess(provider, imageRequest());
    expect(Buffer.from(a).equals(Buffer.from(b))).toBe(true);
  });

  it('varies output with seed and prompt', async () => {
    const provider = new MockProvider({ latencyMs: 1 });
    const base = await runToSuccess(provider, imageRequest());
    const otherSeed = await runToSuccess(provider, imageRequest({ seed: 8 }));
    const otherPrompt = await runToSuccess(
      provider,
      imageRequest({ prompt: 'a neon city at night' }),
    );
    expect(Buffer.from(base).equals(Buffer.from(otherSeed))).toBe(false);
    expect(Buffer.from(base).equals(Buffer.from(otherPrompt))).toBe(false);
  });

  it('honors width and height params', async () => {
    const provider = new MockProvider({ latencyMs: 1 });
    const data = await runToSuccess(provider, imageRequest({ params: { width: 48, height: 24 } }));
    const png = PNG.sync.read(Buffer.from(data));
    expect(png.width).toBe(48);
    expect(png.height).toBe(24);
  });

  it('rejects out-of-range sizes with invalid-input', async () => {
    const provider = new MockProvider();
    await expect(provider.submit(imageRequest({ params: { width: 4 } }))).rejects.toMatchObject({
      code: 'invalid-input',
    });
  });

  it('image-to-image varies with input bytes and requires an input', async () => {
    const provider = new MockProvider({ latencyMs: 1 });
    const edit = (bytes: number[]): GenerationRequest =>
      imageRequest({
        capability: 'image-to-image',
        modelId: 'mock-image-edit',
        inputs: [
          { assetId: 'asset-1', kind: 'image', mimeType: 'image/png', data: new Uint8Array(bytes) },
        ],
      });
    const a = await runToSuccess(provider, edit([1, 2, 3]));
    const b = await runToSuccess(provider, edit([9, 9, 9]));
    expect(Buffer.from(a).equals(Buffer.from(b))).toBe(false);
    await expect(
      provider.submit(imageRequest({ capability: 'image-to-image', modelId: 'mock-image-edit' })),
    ).rejects.toMatchObject({ code: 'invalid-input' });
  });

  it('renders a representative frame for Demo video and requires an image for image-to-video', async () => {
    const provider = new MockProvider({
      latencyMs: 1,
      capabilities: ['text-to-video', 'image-to-video'],
      models: [
        { id: 'demo-t2v', name: 'Demo T2V', capability: 'text-to-video' },
        { id: 'demo-i2v', name: 'Demo I2V', capability: 'image-to-video' },
      ],
    });
    const video = imageRequest({
      capability: 'text-to-video',
      modelId: 'demo-t2v',
      params: { width: 64, height: 36, frames: 25, fps: 16 },
    });
    const data = await runToSuccess(provider, video);
    const png = PNG.sync.read(Buffer.from(data));
    expect({ width: png.width, height: png.height }).toEqual({ width: 64, height: 36 });
    await expect(
      provider.submit({ ...video, capability: 'image-to-video', modelId: 'demo-i2v' }),
    ).rejects.toMatchObject({ code: 'invalid-input' });
  });
});

describe('MockProvider timing and failures', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('stays running until the configured latency elapses', async () => {
    const provider = new MockProvider({ latencyMs: 50 });
    const ref = await provider.submit(imageRequest());
    await vi.advanceTimersByTimeAsync(49);
    const mid = await provider.poll(ref);
    expect(mid.status).toBe('running');
    if (mid.status === 'running') expect(mid.progress).toBeCloseTo(0.98, 1);
    await vi.advanceTimersByTimeAsync(1);
    expect((await provider.poll(ref)).status).toBe('succeeded');
  });

  it('failSubmit injects a retryable failure schedule', async () => {
    const provider = new MockProvider({ failSubmit: { code: 'rate-limit', count: 2 } });
    for (let i = 0; i < 2; i += 1) {
      await expect(provider.submit(imageRequest())).rejects.toSatisfy(
        (error: unknown) =>
          error instanceof ProviderError && error.code === 'rate-limit' && error.retryable,
      );
    }
    await expect(provider.submit(imageRequest())).resolves.toMatchObject({ providerId: 'mock' });
  });

  it('failRun fails the job at completion with error info', async () => {
    const provider = new MockProvider({
      latencyMs: 10,
      failRun: { code: 'provider-down', count: 1 },
    });
    const first = await provider.submit(imageRequest());
    await vi.advanceTimersByTimeAsync(10);
    const failed = await provider.poll(first);
    expect(failed.status).toBe('failed');
    if (failed.status === 'failed') {
      expect(failed.error).toEqual({
        code: 'provider-down',
        message: 'Mock run failure (provider-down).',
        retryable: true,
      });
    }
    const second = await provider.submit(imageRequest());
    await vi.advanceTimersByTimeAsync(10);
    expect((await provider.poll(second)).status).toBe('succeeded');
  });

  it('cancel mid-run yields canceled and is idempotent afterwards', async () => {
    const provider = new MockProvider({ latencyMs: 50 });
    const ref = await provider.submit(imageRequest());
    await vi.advanceTimersByTimeAsync(10);
    await provider.cancel(ref);
    expect((await provider.poll(ref)).status).toBe('canceled');
    await expect(provider.cancel(ref)).resolves.toBeUndefined();
    await vi.advanceTimersByTimeAsync(100);
    expect((await provider.poll(ref)).status).toBe('canceled');
  });

  it('rejects refs for another provider', async () => {
    const provider = new MockProvider({ id: 'mock-a' });
    await expect(
      provider.poll({ providerId: 'mock-b', jobId: 'mock-job-1' }),
    ).rejects.toMatchObject({
      code: 'invalid-input',
    });
  });
});

describe('MockProvider credentials and stream', () => {
  it('demo mode accepts empty credentials', async () => {
    await expect(new MockProvider().validateCredentials({})).resolves.toBeUndefined();
  });

  it('requireKey rejects malformed keys', async () => {
    const provider = new MockProvider({ requireKey: true });
    await expect(provider.validateCredentials({ apiKey: 'sk-live-123' })).rejects.toMatchObject({
      code: 'auth',
    });
    await expect(provider.validateCredentials({ apiKey: 'mock-abc123' })).resolves.toBeUndefined();
  });

  it('streams progress then a terminal event', async () => {
    const provider = new MockProvider({ latencyMs: 20 });
    const ref = await provider.submit(imageRequest());
    const types: string[] = [];
    for await (const event of provider.stream(ref)) types.push(event.type);
    expect(types[types.length - 1]).toBe('succeeded');
    expect(types.slice(0, -1).every((type) => type === 'progress')).toBe(true);
  });

  it('llm variant returns text metadata and no assets', async () => {
    const provider = new MockProvider({ kind: 'llm', latencyMs: 1 });
    const ref = await provider.submit({
      capability: 'text',
      modelId: 'mock-chat',
      prompt: 'hello',
      params: {},
      inputs: [],
    });
    await new Promise((resolve) => setTimeout(resolve, 5));
    const state = await provider.poll(ref);
    expect(state.status).toBe('succeeded');
    if (state.status === 'succeeded') {
      expect(state.result.assets).toEqual([]);
      expect(state.result.metadata.text).toBe('Mock completion for: hello');
    }
  });
});
