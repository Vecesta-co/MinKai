// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Asset, Job, ModelInfo } from '@minkai/shared';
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
  params: { type: 'object' },
  defaults: { width: 512, height: 512, steps: 20, guidance: 7.5 },
  requirement: null,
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
  input: {},
  error: null,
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
      state.calls.push({ url, method, body, headers: (init?.headers ?? {}) as Record<string, string> });
      const json = (data: unknown, status = 200): Response =>
        new Response(JSON.stringify(data), { status, headers: { 'content-type': 'application/json' } });
      if (url === '/api/models') return json([MODEL]);
      if (url === '/api/bootstrap') return json({ token: 'test-token' });
      if (url === '/api/jobs' && method === 'POST') return json(QUEUED, 201);
      if (url === '/api/jobs/j1/cancel' && method === 'POST') return json({ ...QUEUED, status: 'canceled' });
      if (url === '/api/assets?jobId=j1') return json(state.assets);
      return json({ error: { code: 'NOT_FOUND', message: `Unexpected request: ${url}` } }, 404);
    }),
  );
  return state;
}

function renderPage() {
  return render(
    <ThemeProvider>
      <StudioPage />
    </ThemeProvider>,
  );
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
    const prompt = await screen.findByLabelText('Prompt');
    expect(FakeEventSource.latest().url).toBe(EVENTS_PATH);
    fireEvent.change(prompt, { target: { value: 'a serene mountain lake' } });
    fireEvent.click(screen.getByRole('button', { name: 'Generate' }));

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
    const img = await screen.findByRole('img', { name: 'a serene mountain lake' });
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
    fireEvent.change(await screen.findByLabelText('Prompt'), { target: { value: 'a cat' } });
    fireEvent.click(screen.getByRole('button', { name: 'Generate' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Cancel' }));
    await waitFor(() => {
      expect(state.calls.some((c) => c.url === '/api/jobs/j1/cancel' && c.method === 'POST')).toBe(true);
    });
  });

  it('surfaces a failed job error', async () => {
    stubApi();
    renderPage();
    fireEvent.change(await screen.findByLabelText('Prompt'), { target: { value: 'a cat' } });
    fireEvent.click(screen.getByRole('button', { name: 'Generate' }));
    await screen.findByText('Queued');
    act(() => {
      FakeEventSource.latest().emit('job', { ...QUEUED, status: 'failed', error: 'Mock run failure (provider-down).' });
    });
    const alert = await screen.findByRole('alert');
    expect(alert.textContent).toContain('Mock run failure');
  });
});