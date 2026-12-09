// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import axe from 'axe-core';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { MemoryRouter } from 'react-router';
import { ThemeProvider } from '@minkai/ui';
import App from '../src/App';
import { markOnboarded } from '../src/lib/onboarding';
import { APP, APP_RECORD, APP_SUMMARY, ASSET, JOB, PRESET, PROJECT } from './fixtures/phase8';
import { stubDomApis } from './dom-setup';

stubDomApis();

const PROFILE = {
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
      if (url === '/api/apps') return json([APP_SUMMARY]);
      if (url === `/api/apps/${APP.id}`) return json(APP_RECORD);
      if (url === '/api/presets') return json([PRESET]);
      if (url === '/api/projects') return json([PROJECT]);
      if (url === '/api/assets') return json([ASSET]);
      if (url.startsWith('/api/assets')) return json([]);
      if (url === '/api/jobs?limit=200') return json([JOB]);
      if (url.startsWith('/api/jobs')) return json([]);
      return json({});
    }),
  );
}

function renderApp(path: string) {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <ThemeProvider>
        <App />
      </ThemeProvider>
    </MemoryRouter>,
  );
}

beforeEach(() => {
  localStorage.clear();
  markOnboarded();
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

// jsdom cannot compute rendered colors; pnpm contrast gates WCAG AA color pairs.
describe('axe accessibility', () => {
  it.each([
    { path: '/', ready: () => screen.findByLabelText('Prompt') },
    { path: '/canvas', ready: () => screen.findByText('No project selected') },
    { path: '/apps', ready: () => screen.findByLabelText('Search Apps') },
    { path: `/apps?app=${APP.id}`, ready: () => screen.findByLabelText('Scene') },
    { path: '/library', ready: () => screen.findByLabelText('Search Library') },
    { path: '/providers', ready: () => screen.findByLabelText('API key') },
    { path: '/system', ready: () => screen.findByLabelText('Total RAM (GB)') },
    { path: '/settings', ready: () => screen.findByRole('heading', { name: 'Appearance' }) },
    {
      path: '/dev/components',
      ready: () => screen.findByRole('heading', { name: 'pink · light' }),
    },
    { path: '/unknown-route', ready: () => screen.findByLabelText('Prompt') },
  ])(
    '$path has no violations',
    async ({ path, ready }) => {
      stubPages();
      const { container } = renderApp(path);
      await ready();
      const results = await axe.run(container);
      expect(results.violations).toEqual([]);
    },
    60_000,
  );

  it('welcome wizard has no violations', async () => {
    localStorage.clear();
    stubPages();
    renderApp('/');
    await screen.findByRole('heading', { name: 'Welcome to MinKai' });
    await screen.findByText('Detected tier');
    const results = await axe.run(document.body);
    expect(results.violations).toEqual([]);
  }, 60_000);

  it('open command palette has no violations', async () => {
    stubPages();
    renderApp('/');
    fireEvent.keyDown(window, { key: 'k', ctrlKey: true });
    await screen.findByPlaceholderText('Type a command or search…');
    // The palette renders in a portal on document.body, outside the container.
    const results = await axe.run(document.body);
    expect(results.violations).toEqual([]);
  }, 30_000);
});
