// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { MemoryRouter, useLocation } from 'react-router';
import type { Asset, HardwareProfile, Job, ModelInfo } from '@minkai/shared';
import { ThemeProvider } from '@minkai/ui';
import { WelcomeWizard } from '../src/components/onboarding/welcome-wizard';
import { EVENTS_PATH } from '../src/lib/api-client';
import {
  isOnboarded,
  markOnboarded,
  replayOnboarding,
  resetOnboarding,
} from '../src/lib/onboarding';
import { stubDomApis } from './dom-setup';
import { FakeEventSource } from './fake-event-source';

stubDomApis();

const now = '2026-11-13T08:30:00.000Z';

const MODEL: ModelInfo = {
  id: 'sd-1.5',
  name: 'Stable Diffusion 1.5',
  provider: 'mock-local',
  capabilities: ['text-to-image'],
  params: { type: 'object', properties: {} },
  defaults: { width: 512, height: 512, steps: 20, guidance: 7.5 },
  requirement: null,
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
  input: { prompt: 'A serene mountain lake at sunrise, mist over the water, cinematic light' },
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
}

function stubApi() {
  const state = { calls: [] as FetchCall[] };
  vi.stubGlobal(
    'fetch',
    vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      const method = init?.method ?? 'GET';
      const body = typeof init?.body === 'string' ? JSON.parse(init.body) : undefined;
      state.calls.push({ url, method, body });
      const json = (data: unknown, status = 200): Response =>
        new Response(JSON.stringify(data), {
          status,
          headers: { 'content-type': 'application/json' },
        });
      if (url === '/api/models') return json([MODEL]);
      if (url === '/api/system/profile') return json(PROFILE);
      if (url === '/api/bootstrap') return json({ token: 'test-token' });
      if (url === '/api/jobs' && method === 'POST') return json(QUEUED, 201);
      if (url === '/api/assets?jobId=j1') return json([ASSET]);
      return json({ error: { code: 'NOT_FOUND', message: `Unexpected request: ${url}` } }, 404);
    }),
  );
  return state;
}

function LocationProbe() {
  const location = useLocation();
  return <div data-testid="loc">{location.pathname}</div>;
}

function renderWizard(onFinish: () => void) {
  return render(
    <MemoryRouter>
      <ThemeProvider>
        <WelcomeWizard onFinish={onFinish} />
        <LocationProbe />
      </ThemeProvider>
    </MemoryRouter>,
  );
}

// The demo Generate button stays disabled until the catalog resolves a Mock
// model; wait for that real precondition instead of racing the load effect.
async function openDemoAndReady(): Promise<void> {
  fireEvent.click(screen.getByRole('button', { name: /Try a demo/ }));
  await screen.findByLabelText('Prompt');
  await waitFor(() => {
    expect((screen.getByRole('button', { name: 'Generate' }) as HTMLButtonElement).disabled).toBe(
      false,
    );
  });
}

beforeEach(() => {
  FakeEventSource.reset();
  localStorage.clear();
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe('onboarding flag', () => {
  it('starts not onboarded and persists once marked', () => {
    expect(isOnboarded()).toBe(false);
    markOnboarded();
    expect(isOnboarded()).toBe(true);
    resetOnboarding();
    expect(isOnboarded()).toBe(false);
  });

  it('replay clears the flag and notifies the shell', () => {
    markOnboarded();
    const listener = vi.fn();
    window.addEventListener('minkai:replay-onboarding', listener);
    replayOnboarding();
    window.removeEventListener('minkai:replay-onboarding', listener);
    expect(isOnboarded()).toBe(false);
    expect(listener).toHaveBeenCalledTimes(1);
  });
});

describe('WelcomeWizard first-run flow', () => {
  it('reaches a first generation in three clicks and finishes on Open Studio', async () => {
    const state = stubApi();
    const onFinish = vi.fn();
    renderWizard(onFinish);

    // Hardware scan resolves automatically on the welcome step.
    expect(await screen.findByText('Detected tier')).toBeDefined();
    expect(FakeEventSource.instances.length).toBe(0);

    // Click 1: choose the demo path.
    await openDemoAndReady();
    expect(FakeEventSource.latest().url).toBe(EVENTS_PATH);

    // Click 2: generate. The first real job is created here.
    fireEvent.click(screen.getByRole('button', { name: 'Generate' }));
    await waitFor(() => {
      const post = state.calls.find((c) => c.url === '/api/jobs' && c.method === 'POST');
      expect(post?.body).toMatchObject({
        providerId: 'mock-local',
        modelId: 'sd-1.5',
        capability: 'text-to-image',
      });
    });
    act(() => {
      FakeEventSource.latest().emit('job', { ...QUEUED, status: 'running', progress: 0.5 });
    });
    expect(
      (await screen.findByRole('progressbar', { name: 'Demo generation progress' })).getAttribute(
        'aria-valuenow',
      ),
    ).toBe('50');
    act(() => {
      FakeEventSource.latest().emit('job', { ...QUEUED, status: 'succeeded', progress: 1 });
    });
    expect(await screen.findByText('Your first generation is ready')).toBeDefined();
    expect(await screen.findByRole('img', { name: /serene mountain lake/ })).toBeDefined();
    expect(onFinish).not.toHaveBeenCalled();

    // Click 3: open Studio.
    fireEvent.click(screen.getByRole('button', { name: /Open Studio/ }));
    expect(onFinish).toHaveBeenCalledTimes(1);
  });

  it('skip finishes immediately without creating a job', async () => {
    const state = stubApi();
    const onFinish = vi.fn();
    renderWizard(onFinish);
    fireEvent.click(await screen.findByRole('button', { name: 'Skip for now' }));
    expect(onFinish).toHaveBeenCalledTimes(1);
    expect(state.calls.some((c) => c.url === '/api/jobs' && c.method === 'POST')).toBe(false);
  });

  it('Escape dismisses the tour', async () => {
    stubApi();
    const onFinish = vi.fn();
    renderWizard(onFinish);
    await screen.findByText('Detected tier');
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(onFinish).toHaveBeenCalledTimes(1);
  });

  it('hosted path navigates to Providers and finishes', async () => {
    stubApi();
    const onFinish = vi.fn();
    renderWizard(onFinish);
    fireEvent.click(await screen.findByRole('button', { name: /Connect a hosted provider/ }));
    expect(onFinish).toHaveBeenCalledTimes(1);
    expect(screen.getByTestId('loc').textContent).toBe('/providers');
  });

  it('local path navigates to System and finishes', async () => {
    stubApi();
    const onFinish = vi.fn();
    renderWizard(onFinish);
    fireEvent.click(await screen.findByRole('button', { name: /Set up local ComfyUI/ }));
    expect(onFinish).toHaveBeenCalledTimes(1);
    expect(screen.getByTestId('loc').textContent).toBe('/system');
  });

  it('surfaces a failed demo as plain-language guidance with a retry action', async () => {
    const state = stubApi();
    const onFinish = vi.fn();
    renderWizard(onFinish);
    await openDemoAndReady();
    fireEvent.click(screen.getByRole('button', { name: 'Generate' }));
    await waitFor(() => {
      expect(state.calls.some((c) => c.url === '/api/jobs' && c.method === 'POST')).toBe(true);
    });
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
    fireEvent.click(screen.getByRole('button', { name: 'Retry' }));
    await waitFor(() => {
      expect(state.calls.filter((c) => c.url === '/api/jobs' && c.method === 'POST').length).toBe(
        2,
      );
    });
    expect(onFinish).not.toHaveBeenCalled();
  });
});
