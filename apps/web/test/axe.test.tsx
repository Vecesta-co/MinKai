// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import axe from 'axe-core';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { MemoryRouter } from 'react-router';
import { ThemeProvider } from '@minkai/ui';
import App from '../src/App';
import { DevComponentsPage } from '../src/pages/dev-components';
import { ProvidersPage } from '../src/pages/providers';
import { StudioPage } from '../src/pages/studio';
import { SystemPage } from '../src/pages/system';
import { markOnboarded } from '../src/lib/onboarding';
import { stubDomApis } from './dom-setup';

stubDomApis();

const PROFILE = {
  cpu: { model: 'Test CPU', vendor: 'TestVendor', physicalCores: 8, threads: 16, arch: 'x64' },
  memory: { totalGb: 16, freeGb: 8 },
  gpus: [],
  disk: { modelsDirFreeGb: 100 },
  os: { platform: 'win32', release: '10.0.26300' },
  tier: 'mid',
  warnings: [],
};
const MODELS = [
  {
    id: 'sd-1.5',
    name: 'Stable Diffusion 1.5',
    provider: 'mock-local',
    capabilities: ['text-to-image'],
    params: {},
    defaults: { width: 512, height: 512, steps: 20, guidance: 7.5 },
    requirement: null,
  },
];
const PROVIDERS = [
  {
    id: 'mock-hosted',
    displayName: 'Mock Hosted API',
    kind: 'hosted',
    requiresKey: true,
    capabilities: ['text-to-image'],
    models: [{ id: 'mock-image', name: 'Mock Image 1.0', capability: 'text-to-image' }],
    key: null,
    status: 'needs-key',
    verification: 'mock',
  },
  {
    id: 'mock-local',
    displayName: 'Mock Local (ComfyUI-style)',
    kind: 'local',
    requiresKey: false,
    capabilities: ['text-to-image'],
    models: [{ id: 'sd-1.5', name: 'Stable Diffusion 1.5', capability: 'text-to-image' }],
    key: null,
    status: 'ready',
    verification: 'mock',
  },
];

function stubPages(): void {
  vi.stubGlobal(
    'fetch',
    vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      const json = (data: unknown): Response =>
        new Response(JSON.stringify(data), { headers: { 'content-type': 'application/json' } });
      if (url === '/api/system/profile') return json(PROFILE);
      if (url === '/api/models') return json(MODELS);
      if (url === '/api/providers') return json(PROVIDERS);
      if (url === '/api/bootstrap') return json({ token: 'test-token' });
      if (url.startsWith('/api/jobs')) return json([]);
      if (url.startsWith('/api/assets')) return json([]);
      return json({});
    }),
  );
}

beforeEach(() => {
  localStorage.clear();
  // Scan the returning-user shell; the welcome wizard is scanned in its own case.
  markOnboarded();
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

// jsdom cannot compute rendered colors, so axe reports color-contrast as
// "incomplete" rather than a violation; the pnpm contrast script is the gate
// for WCAG AA color pairs.
describe('axe accessibility', () => {
  it('component gallery has no violations', async () => {
    const { container } = render(
      <ThemeProvider>
        <main aria-label="Component gallery">
          <DevComponentsPage />
        </main>
      </ThemeProvider>,
    );
    const results = await axe.run(container);
    expect(results.violations).toEqual([]);
  }, 60_000);

  it('app shell has no violations', async () => {
    stubPages();
    const { container } = render(
      <MemoryRouter initialEntries={['/']}>
        <ThemeProvider>
          <App />
        </ThemeProvider>
      </MemoryRouter>,
    );
    await screen.findByLabelText('Prompt');
    const results = await axe.run(container);
    expect(results.violations).toEqual([]);
  }, 30_000);

  it('open command palette has no violations', async () => {
    stubPages();
    render(
      <MemoryRouter initialEntries={['/']}>
        <ThemeProvider>
          <App />
        </ThemeProvider>
      </MemoryRouter>,
    );
    fireEvent.keyDown(window, { key: 'k', ctrlKey: true });
    await screen.findByPlaceholderText('Type a command or search…');
    // The palette renders in a portal on document.body, outside the container.
    const results = await axe.run(document.body);
    expect(results.violations).toEqual([]);
  }, 30_000);

  it('system page has no violations', async () => {
    const profile = {
      cpu: { model: 'Test CPU', vendor: 'TestVendor', physicalCores: 8, threads: 16, arch: 'x64' },
      memory: { totalGb: 16, freeGb: 8 },
      gpus: [
        {
          vendor: 'nvidia',
          name: 'Test GPU',
          vramTotalGb: 8,
          vramFreeGb: 7,
          driver: '550.54.14',
          backend: 'cuda',
          unifiedMemory: false,
          source: 'nvidia-smi',
        },
      ],
      disk: { modelsDirFreeGb: 100 },
      os: { platform: 'win32', release: '10.0.26300' },
      tier: 'mid',
      warnings: ['Example warning for the accessibility scan.'],
    };
    vi.stubGlobal(
      'fetch',
      vi.fn(async (input: RequestInfo | URL) => {
        const url = String(input);
        const data = url === '/api/system/profile' ? profile : {};
        return new Response(JSON.stringify(data), { headers: { 'content-type': 'application/json' } });
      }),
    );
    const { container } = render(
      <ThemeProvider>
        <SystemPage />
      </ThemeProvider>,
    );
    await screen.findByRole('heading', { name: 'This machine' });
    await screen.findByLabelText('Total RAM (GB)');
    const results = await axe.run(container);
    expect(results.violations).toEqual([]);
  }, 30_000);

  it('providers page has no violations', async () => {
    stubPages();
    const { container } = render(
      <ThemeProvider>
        <ProvidersPage />
      </ThemeProvider>,
    );
    await screen.findByRole('heading', { name: 'Providers' });
    await screen.findByLabelText('API key');
    const results = await axe.run(container);
    expect(results.violations).toEqual([]);
  }, 30_000);

  it('studio page has no violations', async () => {
    stubPages();
    const { container } = render(
      <ThemeProvider>
        <MemoryRouter>
          <StudioPage />
        </MemoryRouter>
      </ThemeProvider>,
    );
    await screen.findByLabelText('Prompt');
    const results = await axe.run(container);
    expect(results.violations).toEqual([]);
  }, 30_000);
});