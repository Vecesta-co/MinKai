// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Gpu, HardwareProfile, Tier } from '@minkai/shared';
import { ThemeProvider } from '@minkai/ui';
import { SystemPage } from '../src/pages/system';
import { stubDomApis } from './dom-setup';
import { FakeEventSource } from './fake-event-source';

stubDomApis();

function testGpu(vramTotalGb: number): Gpu {
  return {
    vendor: 'nvidia',
    name: `Test GPU ${vramTotalGb}GB`,
    vramTotalGb,
    vramFreeGb: vramTotalGb - 0.5,
    driver: '550.54.14',
    backend: 'cuda',
    unifiedMemory: false,
    source: 'nvidia-smi',
  };
}

function testProfile(tier: Tier, vramGb: number | null, ramGb: number): HardwareProfile {
  return {
    cpu: { model: 'Test CPU', vendor: 'TestVendor', physicalCores: 8, threads: 16, arch: 'x64' },
    memory: { totalGb: ramGb, freeGb: ramGb / 2 },
    gpus: vramGb === null ? [] : [testGpu(vramGb)],
    disk: { modelsDirFreeGb: 100 },
    os: { platform: 'win32', release: '10.0.26300' },
    tier,
    warnings: [],
  };
}

interface FetchCall {
  url: string;
  method: string;
  body: unknown;
  headers: Record<string, string>;
}

function stubApi(initial: HardwareProfile) {
  const state = {
    profile: initial,
    override: {} as Record<string, unknown>,
    calls: [] as FetchCall[],
  };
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
      if (url === '/api/system/profile') return json(state.profile);
      if (url === '/api/bootstrap') return json({ token: 'test-token' });
      if (url === '/api/system/refresh') return json(state.profile);
      if (url === '/api/system/override') {
        if (method === 'PUT') {
          state.override = body as Record<string, unknown>;
          return json(body);
        }
        return json(state.override);
      }
      return json({ error: { code: 'NOT_FOUND', message: `Unexpected request: ${url}` } }, 404);
    }),
  );
  return state;
}

function renderPage() {
  return render(
    <ThemeProvider>
      <SystemPage />
    </ThemeProvider>,
  );
}

const MODELS = [
  'Stable Diffusion 1.5',
  'Stable Diffusion XL 1.0',
  'FLUX.1 schnell (fp8)',
  'FLUX.1 dev',
  'Wan 2.1 T2V 1.3B',
] as const;

const TIER_CASES: {
  tier: Tier;
  label: string;
  vramGb: number | null;
  ramGb: number;
  verdicts: Record<(typeof MODELS)[number], string>;
}[] = [
  {
    tier: 'cpu-only',
    label: 'CPU only',
    vramGb: null,
    ramGb: 8,
    verdicts: {
      'Stable Diffusion 1.5': "Won't fit",
      'Stable Diffusion XL 1.0': "Won't fit",
      'FLUX.1 schnell (fp8)': "Won't fit",
      'FLUX.1 dev': "Won't fit",
      'Wan 2.1 T2V 1.3B': "Won't fit",
    },
  },
  {
    tier: 'entry',
    label: 'Entry',
    vramGb: 4,
    ramGb: 8,
    verdicts: {
      'Stable Diffusion 1.5': 'Runs slow',
      'Stable Diffusion XL 1.0': "Won't fit",
      'FLUX.1 schnell (fp8)': "Won't fit",
      'FLUX.1 dev': "Won't fit",
      'Wan 2.1 T2V 1.3B': "Won't fit",
    },
  },
  {
    tier: 'mid',
    label: 'Mid',
    vramGb: 8,
    ramGb: 16,
    verdicts: {
      'Stable Diffusion 1.5': 'Runs well',
      'Stable Diffusion XL 1.0': 'Runs slow',
      'FLUX.1 schnell (fp8)': 'Runs slow',
      'FLUX.1 dev': "Won't fit",
      'Wan 2.1 T2V 1.3B': 'Runs slow',
    },
  },
  {
    tier: 'high',
    label: 'High',
    vramGb: 24,
    ramGb: 32,
    verdicts: {
      'Stable Diffusion 1.5': 'Runs well',
      'Stable Diffusion XL 1.0': 'Runs well',
      'FLUX.1 schnell (fp8)': 'Runs well',
      'FLUX.1 dev': 'Runs well',
      'Wan 2.1 T2V 1.3B': 'Runs well',
    },
  },
  {
    tier: 'workstation',
    label: 'Workstation',
    vramGb: 24,
    ramGb: 64,
    verdicts: {
      'Stable Diffusion 1.5': 'Runs well',
      'Stable Diffusion XL 1.0': 'Runs well',
      'FLUX.1 schnell (fp8)': 'Runs well',
      'FLUX.1 dev': 'Runs well',
      'Wan 2.1 T2V 1.3B': 'Runs well',
    },
  },
];

beforeEach(() => {
  FakeEventSource.reset();
  localStorage.clear();
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe('SystemPage tiers', () => {
  for (const testCase of TIER_CASES) {
    it(`renders the ${testCase.tier} tier with matching fit verdicts`, async () => {
      stubApi(testProfile(testCase.tier, testCase.vramGb, testCase.ramGb));
      renderPage();
      const header = (await screen.findByRole('heading', { name: 'This machine' })).parentElement;
      expect(header).not.toBeNull();
      expect(within(header as HTMLElement).getByText(testCase.label)).toBeDefined();

      if (testCase.vramGb === null) {
        expect(screen.getByText('No GPU detected')).toBeDefined();
      } else {
        expect(screen.getByRole('progressbar', { name: 'VRAM used' })).toBeDefined();
      }

      for (const model of MODELS) {
        const item = screen.getByText(model).closest('li');
        expect(item).not.toBeNull();
        expect(within(item as HTMLElement).getByText(testCase.verdicts[model])).toBeDefined();
      }
    });
  }
});

describe('SystemPage behavior', () => {
  it('shows detection warnings', async () => {
    const profile = testProfile('mid', 8, 16);
    profile.warnings = ['VRAM for Apple Silicon is estimated from total system RAM.'];
    stubApi(profile);
    renderPage();
    expect(await screen.findByText(profile.warnings[0] as string)).toBeDefined();
  });

  it('refreshes detection with a session token and shows the new profile', async () => {
    const state = stubApi(testProfile('entry', 4, 8));
    renderPage();
    await screen.findByRole('heading', { name: 'This machine' });
    state.profile = testProfile('workstation', 24, 64);
    fireEvent.click(screen.getByRole('button', { name: 'Refresh' }));
    const header = (await screen.findByRole('heading', { name: 'This machine' })).parentElement;
    await waitFor(() => {
      expect(within(header as HTMLElement).getByText('Workstation')).toBeDefined();
    });
    const refreshCall = state.calls.find((call) => call.url === '/api/system/refresh');
    expect(refreshCall?.method).toBe('POST');
    expect(refreshCall?.headers['x-session-token']).toBe('test-token');
    // Fastify rejects empty bodies declared as JSON; body-less POSTs must not set content-type.
    expect(refreshCall?.headers['content-type']).toBeUndefined();
  });

  it('loads the stored override and saves edits via PUT', async () => {
    const state = stubApi(testProfile('mid', 8, 16));
    state.override = { memoryTotalGb: 32 };
    renderPage();
    const ramInput = (await screen.findByLabelText('Total RAM (GB)')) as HTMLInputElement;
    await waitFor(() => {
      expect(ramInput.value).toBe('32');
    });
    fireEvent.change(screen.getByLabelText('Tier'), { target: { value: 'high' } });
    fireEvent.change(ramInput, { target: { value: '64' } });
    fireEvent.change(screen.getByLabelText('Primary GPU VRAM (GB)'), { target: { value: '24' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save override' }));
    await waitFor(() => {
      const put = state.calls.find(
        (call) => call.url === '/api/system/override' && call.method === 'PUT',
      );
      expect(put?.body).toEqual({ tier: 'high', memoryTotalGb: 64, primaryVramGb: 24 });
      expect(put?.headers['x-session-token']).toBe('test-token');
    });
    await waitFor(() => {
      expect(state.calls.some((call) => call.url === '/api/system/refresh')).toBe(true);
    });
  });

  it('rejects invalid override values without calling the API', async () => {
    const state = stubApi(testProfile('mid', 8, 16));
    renderPage();
    await screen.findByLabelText('Total RAM (GB)');
    fireEvent.change(screen.getByLabelText('Total RAM (GB)'), { target: { value: '-5' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save override' }));
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(state.calls.some((call) => call.method === 'PUT')).toBe(false);
  });

  it('clears the override with an empty PUT', async () => {
    const state = stubApi(testProfile('mid', 8, 16));
    state.override = { tier: 'high' };
    renderPage();
    fireEvent.click(await screen.findByRole('button', { name: 'Clear' }));
    await waitFor(() => {
      const put = state.calls.find(
        (call) => call.url === '/api/system/override' && call.method === 'PUT',
      );
      expect(put?.body).toEqual({});
    });
  });

  it('shows an error state with a retry button when detection fails', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(
        async () =>
          new Response(JSON.stringify({ error: { code: 'INTERNAL', message: 'probe exploded' } }), {
            status: 500,
          }),
      ),
    );
    renderPage();
    const alert = await screen.findByRole('alert');
    expect(alert.textContent).toContain('probe exploded');
    expect(screen.getByRole('button', { name: 'Try again' })).toBeDefined();
  });
});
