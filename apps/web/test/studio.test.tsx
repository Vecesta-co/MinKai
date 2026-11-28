// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { MemoryRouter } from 'react-router';
import type { Asset, HardwareProfile, Job, ModelInfo, ProviderInfo } from '@minkai/shared';
import { ThemeProvider } from '@minkai/ui';
import { StudioPage } from '../src/pages/studio';
import { EVENTS_PATH } from '../src/lib/api-client';
import { stubDomApis } from './dom-setup';
import { FakeEventSource } from './fake-event-source';

stubDomApis();

const now = '2026-11-12T08:30:00.000Z';

const MODEL: ModelInfo = {
  id: 'sd-1.5',
  name: 'Stable Diffusion 1.5',
  provider: 'mock-local',
  capabilities: ['text-to-image'],
  params: {
    type: 'object',
    properties: {
      width: { type: 'integer', minimum: 64, maximum: 2048 },
      height: { type: 'integer', minimum: 64, maximum: 2048 },
      steps: { type: 'integer', minimum: 1, maximum: 150 },
      guidance: { type: 'number', minimum: 0, maximum: 30 },
    },
  },
  defaults: { width: 512, height: 512, steps: 20, guidance: 7.5 },
  requirement: null,
};

const PROVIDER: ProviderInfo = {
  id: 'mock-local',
  displayName: 'Mock Local (ComfyUI-style)',
  kind: 'local',
  requiresKey: false,
  capabilities: ['text-to-image'],
  models: [{ id: 'sd-1.5', name: 'Stable Diffusion 1.5', capability: 'text-to-image' }],
  key: null,
  status: 'ready',
  verification: 'mock',
};

const PROFILE: HardwareProfile = {
  cpu: { model: 'Test CPU', vendor: 'GenuineTest', physicalCores: 8, threads: 16, arch: 'x64' },
  memory: { totalGb: 32, freeGb: 16 },
  gpus: [],
  disk: { modelsDirFreeGb: 100 },
  os: { platform: 'win32', release: '10.0' },
  tier: 'mid',
  warnings: [],
};

const QUEUED: Job = {
  id: 'j1',
  projectId: null,
  providerId: 'mock-local',
  modelId: 'sd-1.5',
  capability: 'text-to-image',
  status: 'queued',
  progress: 0,
  attempts: 0,
  input: { prompt: 'a serene mountain lake' },
  error: null,
  errorCode: null,
  cost: null,
  createdAt: now,
  updatedAt: now,
};

const ASSET: Asset = {
  id: 'a1',
  projectId: null,
  jobId: 'j1',
  kind: 'image',
  mimeType: 'image/png',
  path: 'assets/ab/a1.png',
  bytes: 100,
  width: 512,
  height: 512,
  durationMs: null,
  favorite: false,
  createdAt: now,
};

interface FetchCall {
  url: string;
  method: string;
  body: unknown;
  headers: Record<string, string>;
}

function stubApi() {
  const state = { calls: [] as FetchCall[], assets: [ASSET] as Asset[] };
  vi.stubGlobal(
    'fetch',
    vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      const method = init?.method ?? 'GET';
      const body = typeof init?.body === 'string' ? JSON.parse(init.body) : undefined;
      state.calls.push({
        url,
        method,
        body,
        headers: (init?.headers ?? {}) as Record<string, string>,
      });
      const json = (data: unknown, status = 200): Response =>
        new Response(JSON.stringify(data), {
          status,
          headers: { 'content-type': 'application/json' },
        });
      if (url === '/api/models') return json([MODEL]);
      if (url === '/api/providers') return json([PROVIDER]);
      if (url === '/api/system/profile') return json(PROFILE);
      if (url === '/api/bootstrap') return json({ token: 'test-token' });
      if (url === '/api/jobs?limit=100') return json([]);
      if (url === '/api/assets') return json([]);
      if (url === '/api/jobs' && method === 'POST') return json(QUEUED, 201);
      if (url === '/api/apps' && method === 'POST')
        return json({ definition: body, source: 'published', createdAt: now, updatedAt: now }, 201);
      if (url === '/api/presets' && method === 'POST')
        return json({ ...body, id: 'p1', createdAt: now, updatedAt: now }, 201);
      if (url === '/api/jobs/j1/cancel' && method === 'POST')
        return json({ ...QUEUED, status: 'canceled' });
      if (url === '/api/assets?jobId=j1') return json(state.assets);
      return json({ error: { code: 'NOT_FOUND', message: `Unexpected request: ${url}` } }, 404);
    }),
  );
  return state;
}

function renderPage() {
  return render(
    <ThemeProvider>
      <MemoryRouter>
        <StudioPage />
      </MemoryRouter>
    </ThemeProvider>,
  );
}

// Generate stays disabled until the catalog reconcile effect auto-selects a
// model. Wait for that real precondition rather than racing the effect, which
// otherwise makes the click a no-op under load (no POST, waitFor times out).
async function generateWith(prompt: string): Promise<void> {
  const model = (await screen.findByLabelText('Model')) as HTMLSelectElement;
  await waitFor(() => expect(model.value).toBe('sd-1.5'));
  fireEvent.change(screen.getByLabelText('Prompt'), { target: { value: prompt } });
  await waitFor(() => {
    expect((screen.getByRole('button', { name: 'Generate' }) as HTMLButtonElement).disabled).toBe(
      false,
    );
  });
  fireEvent.click(screen.getByRole('button', { name: 'Generate' }));
}

beforeEach(() => {
  FakeEventSource.reset();
  localStorage.clear();
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe('StudioPage demo generation', () => {
  it('runs a full generation through the real UI path with the Mock provider', async () => {
    const state = stubApi();
    renderPage();
    await screen.findByLabelText('Prompt');
    expect(FakeEventSource.latest().url).toBe(EVENTS_PATH);
    await generateWith('a serene mountain lake');

    await waitFor(() => {
      const post = state.calls.find((c) => c.url === '/api/jobs' && c.method === 'POST');
      expect(post?.body).toMatchObject({
        providerId: 'mock-local',
        modelId: 'sd-1.5',
        capability: 'text-to-image',
        prompt: 'a serene mountain lake',
        params: { width: 512, height: 512, steps: 20, guidance: 7.5 },
      });
      expect(post?.headers['x-session-token']).toBe('test-token');
    });
    expect(await screen.findByText('Queued')).toBeDefined();

    act(() => {
      FakeEventSource.latest().emit('job', { ...QUEUED, status: 'running', progress: 0.5 });
    });
    const bar = await screen.findByRole('progressbar', { name: 'Generation progress' });
    expect(bar.getAttribute('aria-valuenow')).toBe('50');

    act(() => {
      FakeEventSource.latest().emit('job', { ...QUEUED, status: 'succeeded', progress: 1 });
    });
    const region = screen.getByRole('region', { name: 'Active generations' });
    const img = await within(region).findByRole('img', { name: 'a serene mountain lake' });
    expect(img.getAttribute('src')).toBe('/api/assets/a1/file');
    expect(state.calls.some((c) => c.url === '/api/assets?jobId=j1')).toBe(true);
  });

  it('does not create a job for an empty prompt', async () => {
    const state = stubApi();
    renderPage();
    await screen.findByLabelText('Prompt');
    fireEvent.click(screen.getByRole('button', { name: 'Generate' }));
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(state.calls.some((c) => c.url === '/api/jobs' && c.method === 'POST')).toBe(false);
  });

  it('cancels an active job', async () => {
    const state = stubApi();
    renderPage();
    await generateWith('a cat');
    fireEvent.click(await screen.findByRole('button', { name: 'Cancel' }));
    await waitFor(() => {
      expect(state.calls.some((c) => c.url === '/api/jobs/j1/cancel' && c.method === 'POST')).toBe(
        true,
      );
    });
  });

  it('surfaces a failed job as a plain-language alert with a retry action', async () => {
    stubApi();
    renderPage();
    await generateWith('a cat');
    await screen.findByText('Queued');
    act(() => {
      FakeEventSource.latest().emit('job', {
        ...QUEUED,
        status: 'failed',
        error: 'Mock run failure (provider-down).',
        errorCode: 'provider-down',
      });
    });
    const alert = await screen.findByRole('alert');
    expect(alert.textContent).toContain('Provider unavailable');
    expect(alert.textContent).toContain('Mock run failure');
    expect(screen.getByRole('button', { name: 'Retry' })).toBeDefined();
  });

  it('generates the parameter form from the catalog schema', async () => {
    stubApi();
    renderPage();
    // steps/guidance are generated controls; width/height are managed (aspect).
    expect(await screen.findByLabelText('Steps')).toBeDefined();
    expect(screen.getByLabelText('Guidance')).toBeDefined();
    expect(screen.queryByLabelText('Width')).toBeNull();
  });

  it('compiles cinema controls into the generated job prompt', async () => {
    const state = stubApi();
    renderPage();
    await screen.findByLabelText('Prompt');
    fireEvent.click(screen.getByText('Cinema controls'));
    fireEvent.change(screen.getByLabelText('Shot type'), { target: { value: 'close-up' } });
    fireEvent.change(screen.getByLabelText('Focal length'), { target: { value: '85' } });
    await generateWith('A lantern in the rain');
    await waitFor(() => {
      const post = state.calls.find((call) => call.url === '/api/jobs' && call.method === 'POST');
      expect(post?.body).toMatchObject({ prompt: expect.stringContaining('Cinematic direction:') });
      expect((post?.body as { prompt?: string })?.prompt).toContain('85mm');
    });
  });

  it('publishes selected Studio parameters as an App', async () => {
    const state = stubApi();
    renderPage();
    fireEvent.change(await screen.findByLabelText('Prompt'), {
      target: { value: 'A quiet harbor' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Publish' }));
    fireEvent.click(screen.getByRole('checkbox', { name: /Steps/ }));
    fireEvent.click(screen.getByRole('button', { name: 'Publish App' }));
    await waitFor(() => {
      const post = state.calls.find((call) => call.url === '/api/apps' && call.method === 'POST');
      expect(post?.body).toMatchObject({
        name: 'Stable Diffusion 1.5 App',
        fields: expect.arrayContaining([
          expect.objectContaining({ id: 'scene', path: 'text' }),
          expect.objectContaining({ id: 'param-steps', path: 'params.steps', defaultValue: 20 }),
        ]),
      });
      expect(post?.headers['x-session-token']).toBe('test-token');
    });
  });

  it('saves the effective prompt model and parameters as a preset', async () => {
    const state = stubApi();
    renderPage();
    const model = (await screen.findByLabelText('Model')) as HTMLSelectElement;
    await waitFor(() => expect(model.value).toBe('sd-1.5'));
    fireEvent.change(screen.getByLabelText('Prompt'), {
      target: { value: 'A quiet harbor' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));
    fireEvent.change(screen.getByLabelText('Preset name'), { target: { value: 'Harbor Look' } });
    fireEvent.change(screen.getByLabelText('Tags'), { target: { value: 'Harbor, calm' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save preset' }));
    await waitFor(() => {
      const post = state.calls.find(
        (call) => call.url === '/api/presets' && call.method === 'POST',
      );
      expect(post?.body).toMatchObject({
        name: 'Harbor Look',
        prompt: 'A quiet harbor',
        modelId: 'sd-1.5',
        providerId: 'mock-local',
        params: { steps: 20 },
        tags: ['harbor', 'calm'],
      });
    });
  });
});
