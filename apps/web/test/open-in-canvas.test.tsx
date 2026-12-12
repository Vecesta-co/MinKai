// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router';
import type {
  Asset,
  CanvasGraph,
  HardwareProfile,
  Job,
  ModelInfo,
  ProviderInfo,
} from '@minkai/shared';
import { ThemeProvider, Toaster } from '@minkai/ui';
import { StudioPage } from '../src/pages/studio';
import { EVENTS_PATH } from '../src/lib/api-client';
import { stubDomApis } from './dom-setup';
import { FakeEventSource } from './fake-event-source';

stubDomApis();

const now = '2026-12-10T08:30:00.000Z';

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

const GALLERY_JOB: Job = {
  id: 'g1',
  projectId: null,
  providerId: 'mock-local',
  modelId: 'sd-1.5',
  capability: 'image-to-image',
  status: 'succeeded',
  progress: 1,
  attempts: 1,
  input: {
    prompt: 'gallery prompt',
    negativePrompt: 'gallery negative',
    params: { width: 576, height: 576, steps: 12, guidance: 6 },
    inputs: ['asset-ref'],
    seed: 7,
  },
  error: null,
  errorCode: null,
  cost: null,
  createdAt: now,
  updatedAt: now,
};

const GALLERY_ASSET: Asset = {
  id: 'a1',
  projectId: null,
  jobId: 'g1',
  kind: 'image',
  mimeType: 'image/png',
  path: 'assets/ab/a1.png',
  bytes: 100,
  width: 576,
  height: 576,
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

interface StubOptions {
  projectStatus?: number;
  projectMessage?: string;
  hangJobs?: boolean;
  jobs?: Job[];
  assets?: Asset[];
}

function stubApi(options: StubOptions = {}) {
  const state = { calls: [] as FetchCall[] };
  vi.stubGlobal(
    'fetch',
    vi.fn(async (input: RequestInfo | URL, init?: RequestInit): Promise<Response> => {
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
      if (url === '/api/jobs?limit=100') return json(options.jobs ?? []);
      if (url === '/api/assets') return json(options.assets ?? []);
      if (url === '/api/jobs' && method === 'POST') {
        if (options.hangJobs) return new Promise<Response>(() => undefined);
        return json(QUEUED, 201);
      }
      if (url === '/api/projects' && method === 'POST') {
        if (options.projectStatus !== undefined) {
          return json(
            {
              error: {
                code: 'PROJECT_CREATE_FAILED',
                message: options.projectMessage ?? 'Could not create project',
              },
            },
            options.projectStatus,
          );
        }
        return json(
          {
            id: 'p1',
            name: (body as { name: string }).name,
            graph: (body as { graph: unknown }).graph,
            revision: 0,
            createdAt: now,
            updatedAt: now,
          },
          201,
        );
      }
      return json({ error: { code: 'NOT_FOUND', message: `Unexpected request: ${url}` } }, 404);
    }),
  );
  return state;
}

function LocationProbe() {
  const location = useLocation();
  return (
    <div data-testid="location">
      {location.pathname}
      {location.search}
    </div>
  );
}

function renderStudio() {
  return render(
    <ThemeProvider>
      <MemoryRouter initialEntries={['/']}>
        <Routes>
          <Route path="/" element={<StudioPage />} />
          <Route path="/canvas" element={<LocationProbe />} />
        </Routes>
      </MemoryRouter>
      <Toaster />
    </ThemeProvider>,
  );
}

async function selectModelAndPrompt(prompt: string): Promise<void> {
  const model = (await screen.findByLabelText('Model')) as HTMLSelectElement;
  await waitFor(() => expect(model.value).toBe('sd-1.5'));
  fireEvent.change(screen.getByLabelText('Prompt'), { target: { value: prompt } });
}

function projectPost(state: ReturnType<typeof stubApi>) {
  const call = state.calls.find(
    (entry) => entry.url === '/api/projects' && entry.method === 'POST',
  );
  return call?.body as { name: string; graph: CanvasGraph } | undefined;
}

beforeEach(() => {
  FakeEventSource.reset();
  localStorage.clear();
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe('Open in Canvas', () => {
  it('posts a new project built from the current Studio form and navigates to it', async () => {
    const state = stubApi();
    renderStudio();
    await selectModelAndPrompt('a quiet harbor');
    expect(FakeEventSource.latest().url).toBe(EVENTS_PATH);

    fireEvent.click(screen.getByTestId('open-in-canvas'));

    await waitFor(() => expect(projectPost(state)).toBeDefined());
    const post = projectPost(state);
    expect(post?.name).toMatch(/^sd-1\.5 · \d{4}-\d{2}-\d{2} \d{2}:\d{2}$/);
    expect(post?.graph.nodes.map((node) => node.type)).toEqual(['prompt', 'model', 'output']);
    const promptNode = post?.graph.nodes.find((node) => node.type === 'prompt');
    expect(promptNode?.data.text).toBe('a quiet harbor');
    const modelNode = post?.graph.nodes.find((node) => node.type === 'model');
    expect(modelNode?.data).toMatchObject({
      modelId: 'sd-1.5',
      output: 'image',
      params: { width: 512, height: 512, steps: 20, guidance: 7.5 },
    });
    expect(post?.graph.edges.map((edge) => edge.targetPort)).toEqual(['prompt', 'image']);
    expect(
      state.calls.find((entry) => entry.url === '/api/projects')?.headers['x-session-token'],
    ).toBe('test-token');

    expect((await screen.findByTestId('location')).textContent).toContain('/canvas?project=p1');
    expect(await screen.findByText(/Created project sd-1\.5/)).toBeDefined();
  });

  it('stays on Studio and reports the reason when project creation fails', async () => {
    const state = stubApi({ projectStatus: 500, projectMessage: 'Project store offline' });
    renderStudio();
    await selectModelAndPrompt('a quiet harbor');

    fireEvent.click(screen.getByTestId('open-in-canvas'));

    expect(await screen.findByText('Project store offline')).toBeDefined();
    expect(screen.queryByTestId('location')).toBeNull();
    expect(screen.getByLabelText('Prompt')).toBeDefined();
    expect(projectPost(state)).toBeDefined();
  });

  it('is disabled with a tooltip while a generation is in progress', async () => {
    const state = stubApi({ hangJobs: true });
    renderStudio();
    await selectModelAndPrompt('a hanging generation');

    const generate = screen.getByRole('button', { name: 'Generate' }) as HTMLButtonElement;
    await waitFor(() => expect(generate.disabled).toBe(false));
    fireEvent.click(generate);

    const open = screen.getByTestId('open-in-canvas') as HTMLButtonElement;
    await waitFor(() => expect(open.disabled).toBe(true));
    expect(open.getAttribute('title')).toBe('Finish current generation first');
    expect(state.calls.some((entry) => entry.url === '/api/projects')).toBe(false);
  });

  it('rebuilds the graph from a gallery item rather than the current form', async () => {
    const state = stubApi({ jobs: [GALLERY_JOB], assets: [GALLERY_ASSET] });
    renderStudio();
    await selectModelAndPrompt('a different form prompt');

    fireEvent.click(await screen.findByTestId('gallery-open-in-canvas-g1'));

    await waitFor(() => expect(projectPost(state)).toBeDefined());
    const graph = projectPost(state)?.graph;
    expect(graph?.nodes.map((node) => node.type)).toEqual([
      'prompt',
      'image-input',
      'model',
      'output',
    ]);
    expect(graph?.nodes.find((node) => node.type === 'prompt')?.data.text).toBe('gallery prompt');
    expect(graph?.nodes.find((node) => node.type === 'image-input')?.data.assetId).toBe(
      'asset-ref',
    );
    const modelNode = graph?.nodes.find((node) => node.type === 'model');
    expect(modelNode?.data).toMatchObject({
      modelId: 'sd-1.5',
      negativePrompt: 'gallery negative',
      seed: 7,
      params: { width: 576, height: 576, steps: 12, guidance: 6 },
    });
  });
});
