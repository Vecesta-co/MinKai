import { afterEach, describe, expect, it } from 'vitest';
import { FakeComfyServer, fakePng } from '@minkai/fake-comfyui';
import { ComfyUIProvider } from '../src/comfyui/provider.js';
import { ComfyClient } from '../src/comfyui/client.js';
import { isProviderError } from '../src/errors.js';
import type { GenerationRequest, ProviderJobRef, ProviderPollResult } from '../src/types.js';

let fake: FakeComfyServer | null = null;
let provider: ComfyUIProvider | null = null;

afterEach(async () => {
  provider?.dispose();
  provider = null;
  await fake?.stop();
  fake = null;
});

async function setup(
  options: ConstructorParameters<typeof FakeComfyServer>[0] = {},
  clientId = 'test-client',
): Promise<{ fake: FakeComfyServer; provider: ComfyUIProvider }> {
  fake = new FakeComfyServer({ stepDelayMs: 1, ...options });
  await fake.start();
  provider = new ComfyUIProvider({
    baseUrl: fake.baseUrl,
    clientId,
    socketWaitMs: 1000,
    backoffBaseMs: 20,
    backoffCapMs: 100,
  });
  return { fake, provider };
}

function request(overrides: Partial<GenerationRequest> = {}): GenerationRequest {
  return {
    capability: 'text-to-image',
    modelId: 'comfyui-sd15-t2i',
    prompt: 'a red panda',
    params: {},
    inputs: [],
    ...overrides,
  };
}

const sleep = (ms: number): Promise<void> => new Promise((resolve) => setTimeout(resolve, ms));

async function waitFor(
  predicate: () => boolean | Promise<boolean>,
  timeoutMs = 5000,
): Promise<void> {
  const deadline = Date.now() + timeoutMs;
  while (!(await predicate())) {
    if (Date.now() > deadline) throw new Error('waitFor timed out');
    await sleep(10);
  }
}

async function runToCompletion(
  target: ComfyUIProvider,
  ref: ProviderJobRef,
  timeoutMs = 6000,
): Promise<ProviderPollResult> {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    const state = await target.poll(ref);
    if (state.status === 'succeeded' || state.status === 'failed' || state.status === 'canceled')
      return state;
    await sleep(10);
  }
  throw new Error('run did not complete in time');
}

describe('ComfyUIProvider against the fake server', () => {
  it('runs text-to-image end to end and stores a PNG asset', async () => {
    const { provider: comfy } = await setup();
    const ref = await comfy.submit(request());
    const state = await runToCompletion(comfy, ref);
    expect(state.status).toBe('succeeded');
    if (state.status !== 'succeeded') throw new Error('unreachable');
    expect(state.result.assets).toHaveLength(1);
    expect(state.result.assets[0]).toMatchObject({ kind: 'image', mimeType: 'image/png' });
    expect(state.result.assets[0]?.data.byteLength).toBeGreaterThan(0);
    expect(state.result.metadata).toMatchObject({
      provider: 'comfyui',
      template: 'comfyui-sd15-t2i',
    });
  });

  it('runs text-to-video and stores a WEBM asset', async () => {
    const { provider: comfy } = await setup();
    const ref = await comfy.submit(
      request({ capability: 'text-to-video', modelId: 'comfyui-wan22-t2v' }),
    );
    const state = await runToCompletion(comfy, ref);
    expect(state.status).toBe('succeeded');
    if (state.status !== 'succeeded') throw new Error('unreachable');
    expect(state.result.assets[0]).toMatchObject({ kind: 'video', mimeType: 'video/webm' });
  });

  it('uploads the input image for image-to-image and runs', async () => {
    const { fake: server, provider: comfy } = await setup();
    const ref = await comfy.submit(
      request({
        capability: 'image-to-image',
        modelId: 'comfyui-sd15-i2i',
        inputs: [{ assetId: 'asset-1', kind: 'image', mimeType: 'image/png', data: fakePng(7) }],
      }),
    );
    const state = await runToCompletion(comfy, ref);
    expect(state.status).toBe('succeeded');
    expect(server.uploads.has('minkai-asset-1.png')).toBe(true);
    expect(server.log.some((entry) => entry.url === '/upload/image')).toBe(true);
  });

  it('reads V3 combo shapes and still completes a run', async () => {
    const { provider: comfy } = await setup({ comboStyle: 'v3' });
    const ref = await comfy.submit(request());
    expect((await runToCompletion(comfy, ref)).status).toBe('succeeded');
  });

  it('reports a missing model file with an actionable, non-retryable error', async () => {
    const { provider: comfy } = await setup({ models: {} });
    await expect(comfy.submit(request())).rejects.toMatchObject({
      code: 'invalid-input',
      retryable: false,
    });
    const check = await comfy.preflight('comfyui-sd15-t2i');
    expect(check.ok).toBe(false);
    expect(check.message).toContain('v1-5-pruned-emaonly-fp16.safetensors');
    expect(check.message).toContain('ComfyUI/models/checkpoints/');
    expect(check.message).toContain('MinKai never downloads model weights');
  });

  it('reports a missing node class with an actionable error', async () => {
    const { provider: comfy } = await setup({ missingNodes: ['KSampler'] });
    await expect(comfy.submit(request())).rejects.toThrow(/KSampler/);
    const check = await comfy.preflight('comfyui-sd15-t2i');
    expect(check.missingNodes).toContain('KSampler');
    expect(check.message).toContain('update ComfyUI');
  });

  it('surfaces an execution_error as a failed, non-retryable poll', async () => {
    const { fake: server, provider: comfy } = await setup();
    server.forcedScenario = 'error-oom';
    const ref = await comfy.submit(request());
    const state = await runToCompletion(comfy, ref);
    expect(state.status).toBe('failed');
    if (state.status !== 'failed') throw new Error('unreachable');
    expect(state.error.retryable).toBe(false);
    expect(state.error.message).toContain('CUDA out of memory');
    expect(state.error.message).toContain('KSampler');
  });

  it('cancels a running prompt via interrupt and queue delete', async () => {
    const { fake: server, provider: comfy } = await setup({ stepDelayMs: 40 });
    const ref = await comfy.submit(request());
    await waitFor(async () => (await comfy.poll(ref)).status === 'running');
    await comfy.cancel(ref);
    expect(server.active).toBeNull();
    expect(server.log.some((entry) => entry.url === '/interrupt')).toBe(true);
    expect(server.log.some((entry) => entry.url === '/queue')).toBe(true);
    const entry = server.history.get(ref.jobId);
    expect(entry?.status.messages.map((message) => message[0])).toContain('execution_interrupted');
  });

  it('survives a mid-run disconnect and reconnects to finish', async () => {
    const { fake: server, provider: comfy } = await setup({ mode: 'manual' }, 'reconnect-client');
    const ref = await comfy.submit(request());
    server.step(); // execution_start
    server.step(); // executing node 1
    await waitFor(async () => (await comfy.poll(ref)).status === 'running');

    server.dropClients();
    // While disconnected the run is unresolved: still running, not hung.
    const duringDrop = await comfy.poll(ref);
    expect(duringDrop.status).toBe('running');

    await waitFor(() => server.hasClient('reconnect-client'));
    while (server.step()) {
      // drain the recorded sequence into the reconnected socket
    }
    const state = await runToCompletion(comfy, ref);
    expect(state.status).toBe('succeeded');
  });

  it('confirms a run that finished during a disconnect via /history', async () => {
    const { fake: server, provider: comfy } = await setup({ mode: 'manual' }, 'late-client');
    const ref = await comfy.submit(request());
    server.step(); // execution_start
    await waitFor(async () => (await comfy.poll(ref)).status === 'running');
    server.dropClients();
    // Finish the whole run while the client is gone.
    while (server.step()) {
      // drain
    }
    await waitFor(() => server.history.has(ref.jobId));
    const state = await runToCompletion(comfy, ref);
    expect(state.status).toBe('succeeded');
  });

  it('authenticates with a custom header and rejects without it', async () => {
    const { fake: server, provider: comfy } = await setup({
      auth: { name: 'X-Api-Key', value: 'tok' },
    });
    await expect(comfy.validateCredentials()).rejects.toMatchObject({ code: 'auth' });
    comfy.dispose();
    provider = new ComfyUIProvider({
      baseUrl: server.baseUrl,
      authHeader: { name: 'X-Api-Key', value: 'tok' },
      clientId: 'auth-client',
    });
    await provider.validateCredentials();
    const ref = await provider.submit(request());
    expect((await runToCompletion(provider, ref)).status).toBe('succeeded');
  });

  it('discovers version, devices and per-template readiness', async () => {
    const { provider: comfy } = await setup();
    const discovery = await comfy.discover();
    expect(discovery.version).toBe('0.3.60-fake');
    expect(discovery.devices[0]?.type).toBe('cuda');
    expect(discovery.nodeCount).toBeGreaterThan(5);
    expect(discovery.templates.every((template) => template.ready)).toBe(true);
    expect(discovery.models.checkpoints).toContain('v1-5-pruned-emaonly-fp16.safetensors');
  });
});

describe('ComfyClient prompt rejection', () => {
  it('turns node_errors into a readable invalid-input error', async () => {
    fake = new FakeComfyServer();
    await fake.start();
    const client = new ComfyClient({ baseUrl: fake.baseUrl });
    const badGraph = { '1': { class_type: 'NoSuchNode', inputs: {} } };
    try {
      await client.queuePrompt(badGraph, 'c', '00000000-0000-4000-8000-000000000000');
      throw new Error('expected rejection');
    } catch (error) {
      expect(isProviderError(error)).toBe(true);
      if (isProviderError(error)) {
        expect(error.code).toBe('invalid-input');
        expect(error.message).toContain('node 1');
        expect(error.message).toContain('NoSuchNode');
      }
    }
  });
});
